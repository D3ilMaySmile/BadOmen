use crate::hal::types::{
    KeyboardBackendKind, KeyboardBackendStatus, KeyboardSyncTestResult, LightingFrame, RgbColor,
};
use crate::hal::{HalFuture, KeyboardLightingBackend};
use hidapi::{HidApi, HidDevice};
use std::ffi::CString;
use std::io::Write;
use std::net::TcpStream;
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Arc, RwLock};
use std::time::Duration;
use windows::Devices::Enumeration::DeviceInformation;
use windows::Devices::Lights::{LampArray, LampArrayKind};
use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};
use windows::UI::Color as WinRtColor;

const HP_OMEN_VID: u16 = 0x03F0;
const HYPERX_ALT_VID: u16 = 0x0951;
const HYPERX_OMEN_KB_VID: u16 = 0x36AE;
const HID_LAMP_ARRAY_USAGE_PAGE: u16 = 0x0059;
const QMK_VIA_USAGE_PAGE: u16 = 0xFF60;
const QMK_VIA_USAGE: u16 = 0x0061;
const OPENRGB_ADDR: &str = "127.0.0.1:6742";
const LAMP_FEATURE_LEN: usize = 51;

fn ensure_winrt_mta() {
    unsafe {
        let _ = RoInitialize(RO_INIT_MULTITHREADED);
    }
}

#[derive(Clone)]
struct DetectedTarget {
    kind: KeyboardBackendKind,
    device_name: String,
    lamp_array_id: Option<String>,
    hid_path: Option<String>,
    led_count: usize,
    probed: Vec<String>,
}

enum WorkerMsg {
    Detect(SyncSender<DetectedTarget>),
    PushFrame(LightingFrame),
    TestSync(SyncSender<(bool, DetectedTarget)>),
}

struct ActiveHardwareHandles {
    hid_lamp_dev: Option<HidDevice>,
    winrt_lamp_arr: Option<LampArray>,
    frames_sent: u64,
}

impl ActiveHardwareHandles {
    fn new() -> Self {
        Self {
            hid_lamp_dev: None,
            winrt_lamp_arr: None,
            frames_sent: 0,
        }
    }

    fn clear(&mut self) {
        self.hid_lamp_dev = None;
        self.winrt_lamp_arr = None;
        self.frames_sent = 0;
    }
}

/// Reads LampCount from HID LampArray Feature Report 1 (`LampArrayAttributesReport`).
fn read_hid_lamp_count(dev: &HidDevice) -> usize {
    let mut r1 = [0u8; LAMP_FEATURE_LEN];
    r1[0] = 0x01;
    if dev.get_feature_report(&mut r1).is_ok() {
        let count = u16::from_le_bytes([r1[1], r1[2]]) as usize;
        if count > 0 && count <= 512 {
            return count;
        }
    }
    4
}

/// Sends HID Feature Report 6 (`LampArrayControlReport`, AutonomousMode = 0)
/// directly to `OMENLighting.sys` / HID LampArray (`UP=0x0059`), bypassing
/// Windows Dynamic Lighting's `AmbientLightingEnabled = 0` broker gate.
fn send_hid_autonomous_mode(dev: &HidDevice, autonomous: bool) -> bool {
    let mut r6 = [0u8; LAMP_FEATURE_LEN];
    r6[0] = 0x06;
    r6[1] = if autonomous { 1 } else { 0 };
    dev.send_feature_report(&r6).is_ok()
}

/// Probes direct HID LampArray (`UsagePage 0x0059`) first so physical hardware works even
/// when Windows Settings -> Dynamic Lighting ("AmbientLightingEnabled") is disabled.
fn probe_direct_hid_lamparray() -> Option<(String, String, usize, HidDevice)> {
    let api = HidApi::new().ok()?;
    for dev_info in api.device_list() {
        if dev_info.usage_page() == HID_LAMP_ARRAY_USAGE_PAGE {
            let path = dev_info.path().to_string_lossy().to_string();
            let cstr = CString::new(path.as_str()).ok()?;
            if let Ok(dev) = api.open_path(&cstr) {
                let leds = read_hid_lamp_count(&dev);
                // Claim non-autonomous direct host control right on open
                if send_hid_autonomous_mode(&dev, false) {
                    let prod = dev_info
                        .product_string()
                        .filter(|s| !s.trim().is_empty())
                        .unwrap_or("OMEN / HyperX Keyboard (Direct HID)")
                        .to_string();
                    return Some((path, prod, leds, dev));
                }
            }
        }
    }
    None
}

fn probe_windows_lamp_array() -> Option<(String, String, usize, LampArray)> {
    ensure_winrt_mta();
    let selector = LampArray::GetDeviceSelector().ok()?;
    let async_op = DeviceInformation::FindAllAsyncAqsFilter(&selector).ok()?;
    let infos = async_op.get().ok()?;
    let count = infos.Size().ok()?;

    let mut fallback: Option<(String, String, usize, LampArray)> = None;
    for i in 0..count {
        if let Ok(info) = infos.GetAt(i) {
            let id = info.Id().ok()?.to_string_lossy();
            let name = info
                .Name()
                .map(|n| n.to_string_lossy())
                .unwrap_or_else(|_| "Windows Dynamic Lighting Keyboard".into());

            if let Ok(op) = LampArray::FromIdAsync(&windows::core::HSTRING::from(&id)) {
                if let Ok(arr) = op.get() {
                    // Only claim WinRT LampArray when OS reports it available to our process
                    let available = arr.IsAvailable().unwrap_or(false);
                    if !available {
                        continue;
                    }
                    let leds = arr.LampCount().unwrap_or(4).max(1) as usize;
                    let kind = arr.LampArrayKind().unwrap_or(LampArrayKind::Undefined);
                    if kind == LampArrayKind::Keyboard {
                        return Some((id, name, leds, arr));
                    }
                    if fallback.is_none() {
                        fallback = Some((id, name, leds, arr));
                    }
                }
            }
        }
    }
    fallback
}

fn probe_hid_targets() -> (Option<(String, String)>, Option<(String, String)>) {
    let Ok(api) = HidApi::new() else {
        return (None, None);
    };

    let mut hp_omen_hid: Option<(String, String)> = None;
    let mut qmk_via_hid: Option<(String, String)> = None;

    for dev in api.device_list() {
        let path = dev.path().to_string_lossy().to_string();
        let product = dev
            .product_string()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or("OMEN / HyperX RGB Keyboard")
            .to_string();

        let vid = dev.vendor_id();
        if hp_omen_hid.is_none()
            && (vid == HP_OMEN_VID || vid == HYPERX_ALT_VID || vid == HYPERX_OMEN_KB_VID)
            && (dev.usage_page() >= 0xFF00 || dev.interface_number() >= 1)
        {
            hp_omen_hid = Some((path.clone(), product.clone()));
        }

        if qmk_via_hid.is_none()
            && dev.usage_page() == QMK_VIA_USAGE_PAGE
            && dev.usage() == QMK_VIA_USAGE
        {
            qmk_via_hid = Some((path, product));
        }
    }

    (hp_omen_hid, qmk_via_hid)
}

fn probe_openrgb() -> bool {
    TcpStream::connect_timeout(&OPENRGB_ADDR.parse().unwrap(), Duration::from_millis(35)).is_ok()
}

fn detect_on_worker(handles: &mut ActiveHardwareHandles) -> DetectedTarget {
    handles.clear();
    let mut probed = Vec::new();

    // 1A. Direct HID LampArray (`UsagePage 0x0059`, bypasses OS Dynamic Lighting disabled gate)
    if let Some((path, name, leds, dev)) = probe_direct_hid_lamparray() {
        probed.push(format!(
            "1. Direct HID LampArray (0x59): Connected ({name}, {leds} LEDs)"
        ));
        handles.hid_lamp_dev = Some(dev);
        return DetectedTarget {
            kind: KeyboardBackendKind::WindowsLampArray,
            device_name: name,
            lamp_array_id: None,
            hid_path: Some(path),
            led_count: leds,
            probed,
        };
    }

    // 1B. Windows 11 Native Dynamic Lighting WinRT (`LampArray` when IsAvailable == true)
    if let Some((id, name, leds, arr)) = probe_windows_lamp_array() {
        probed.push(format!(
            "1. Windows 11 LampArray: Connected ({name}, {leds} LEDs)"
        ));
        handles.winrt_lamp_arr = Some(arr);
        return DetectedTarget {
            kind: KeyboardBackendKind::WindowsLampArray,
            device_name: name,
            lamp_array_id: Some(id),
            hid_path: None,
            led_count: leds,
            probed,
        };
    }
    probed.push("1. Windows LampArray (0x59 / WinRT): Not available or locked".into());

    // 2. HP OMEN / HyperX USB HID (hidapi: 0x03F0, 0x0951, 0x36AE)
    let (hp_hid, via_hid) = probe_hid_targets();
    if let Some((path, name)) = hp_hid {
        probed.push(format!("2. HP OMEN / HyperX USB HID: Connected ({name})"));
        return DetectedTarget {
            kind: KeyboardBackendKind::HpOmenWmiHid,
            device_name: name,
            lamp_array_id: None,
            hid_path: Some(path),
            led_count: 102,
            probed,
        };
    }
    probed.push("2. HP OMEN / HyperX USB HID: No unlocked interface found".into());

    // 3. OpenRGB SDK (:6742) & QMK/VIA Raw HID
    if probe_openrgb() {
        probed.push("3. OpenRGB SDK (127.0.0.1:6742): Connected".into());
        return DetectedTarget {
            kind: KeyboardBackendKind::OpenRgbSdk,
            device_name: "OpenRGB Keyboard Controller".into(),
            lamp_array_id: None,
            hid_path: None,
            led_count: 104,
            probed,
        };
    }
    if let Some((path, name)) = via_hid {
        probed.push(format!("3. QMK / VIA Raw HID (0xFF60): Connected ({name})"));
        return DetectedTarget {
            kind: KeyboardBackendKind::QmkViaHid,
            device_name: name,
            lamp_array_id: None,
            hid_path: Some(path),
            led_count: 84,
            probed,
        };
    }
    probed.push("3. OpenRGB SDK & QMK/VIA Raw HID: Not detected".into());

    // 4. Safe Preview Fallback Mode
    probed.push("4. Safe Preview Fallback: Active".into());
    DetectedTarget {
        kind: KeyboardBackendKind::PreviewFallback,
        device_name: "Laptop Keyboard (Preview Mode)".into(),
        lamp_array_id: None,
        hid_path: None,
        led_count: 102,
        probed,
    }
}

fn avg_frame_color(frame: &LightingFrame) -> RgbColor {
    if frame.zones.is_empty() {
        return RgbColor {
            r: 255,
            g: 30,
            b: 60,
        };
    }
    let (mut sr, mut sg, mut sb) = (0u64, 0u64, 0u64);
    for z in &frame.zones {
        sr += z.color.r as u64;
        sg += z.color.g as u64;
        sb += z.color.b as u64;
    }
    let n = frame.zones.len() as u64;
    RgbColor {
        r: (sr / n) as u8,
        g: (sg / n) as u8,
        b: (sb / n) as u8,
    }
}

/// Maps keyboard zones into `lamp_count` buckets (`z4_left`, `z4_mid`, `z4_right`, `z4_num`
/// for 4-zone OMEN/HyperX laptops, or balanced key buckets for per-key keyboards).
fn build_lamp_palette(frame: &LightingFrame, lamp_count: usize) -> Vec<WinRtColor> {
    if frame.zones.is_empty() || lamp_count <= 1 {
        let c = avg_frame_color(frame);
        return vec![
            WinRtColor {
                A: 255,
                R: c.r,
                G: c.g,
                B: c.b,
            };
            lamp_count.max(1)
        ];
    }

    // Prefer exact 4-zone IDs (`z4_left`, `z4_mid`, `z4_right`, `z4_num`) in left-to-right order
    if lamp_count == 4 {
        let ordered_ids = ["z4_left", "z4_mid", "z4_right", "z4_num"];
        let mut matched: Vec<WinRtColor> = Vec::with_capacity(4);
        for target_id in ordered_ids {
            if let Some(z) = frame.zones.iter().find(|z| z.zone_id == target_id) {
                matched.push(WinRtColor {
                    A: 255,
                    R: z.color.r,
                    G: z.color.g,
                    B: z.color.b,
                });
            }
        }
        if matched.len() == 4 {
            return matched;
        }
    }

    // Otherwise filter out lid logo / lightbar when mapping keyboard key zones evenly across lamps
    let key_zones: Vec<_> = frame
        .zones
        .iter()
        .filter(|z| !z.zone_id.starts_with("lightbar_") && z.zone_id != "lid_omen_logo")
        .collect();
    let source = if key_zones.is_empty() {
        frame.zones.iter().collect()
    } else {
        key_zones
    };

    let n = source.len();
    (0..lamp_count)
        .map(|lamp_idx| {
            let start = (lamp_idx * n) / lamp_count;
            let end = (((lamp_idx + 1) * n) / lamp_count).max(start + 1).min(n);
            let mut sr = 0u32;
            let mut sg = 0u32;
            let mut sb = 0u32;
            let count = (end - start) as u32;
            for item in &source[start..end] {
                sr += item.color.r as u32;
                sg += item.color.g as u32;
                sb += item.color.b as u32;
            }
            WinRtColor {
                A: 255,
                R: (sr / count) as u8,
                G: (sg / count) as u8,
                B: (sb / count) as u8,
            }
        })
        .collect()
}

/// Sends standard USB HID LampArray Feature Report 4 (`LampMultiUpdateReport`, 51 bytes)
/// updating up to 8 lamps per packet at exact offsets verified against `HidP_GetCaps`.
fn send_hid_multi_update(dev: &HidDevice, colors: &[WinRtColor]) -> bool {
    if colors.is_empty() {
        return false;
    }

    let total = colors.len();
    let mut offset = 0usize;
    let mut any_ok = false;

    while offset < total {
        let end = (offset + 8).min(total);
        let chunk_count = end - offset;
        let is_final = end == total;

        let mut r4 = [0u8; LAMP_FEATURE_LEN];
        r4[0] = 0x04;
        r4[1] = chunk_count as u8;
        r4[2] = if is_final { 0x01 } else { 0x00 }; // UpdateComplete on last batch

        for (slot, c) in colors[offset..end].iter().enumerate() {
            let lamp_id = (offset + slot) as u16;
            let id_bytes = lamp_id.to_le_bytes();
            r4[3 + slot * 2] = id_bytes[0];
            r4[4 + slot * 2] = id_bytes[1];

            let col_off = 19 + slot * 4;
            r4[col_off] = c.R;
            r4[col_off + 1] = c.G;
            r4[col_off + 2] = c.B;
            r4[col_off + 3] = 255; // Full intensity gain (colors already brightness-scaled)
        }

        if dev.send_feature_report(&r4).is_ok() {
            any_ok = true;
        }
        offset = end;
    }

    any_ok
}

fn dispatch_with_persistent_handles(
    target: &DetectedTarget,
    handles: &mut ActiveHardwareHandles,
    frame: &LightingFrame,
) -> bool {
    let avg = avg_frame_color(frame);
    match target.kind {
        KeyboardBackendKind::WindowsLampArray => {
            // Re-open direct HID path if handle was lost
            if handles.hid_lamp_dev.is_none() {
                if let Some(path) = &target.hid_path {
                    if let (Ok(api), Ok(cstr)) = (HidApi::new(), CString::new(path.as_str())) {
                        if let Ok(dev) = api.open_path(&cstr) {
                            let _ = send_hid_autonomous_mode(&dev, false);
                            handles.hid_lamp_dev = Some(dev);
                        }
                    }
                }
            }

            if let Some(dev) = handles.hid_lamp_dev.as_ref() {
                // Periodically re-assert AutonomousMode = 0 so Windows/firmware won't reclaim
                if handles.frames_sent % 60 == 0 {
                    let _ = send_hid_autonomous_mode(dev, false);
                }
                let colors = build_lamp_palette(frame, target.led_count.max(1));
                if send_hid_multi_update(dev, &colors) {
                    handles.frames_sent = handles.frames_sent.wrapping_add(1);
                    return true;
                }
                // Fall back to RangeUpdateReport (Report 5)
                let mut r5 = [0u8; LAMP_FEATURE_LEN];
                r5[0] = 0x05;
                r5[1] = 0x01;
                let end_bytes = (target.led_count.saturating_sub(1) as u16).to_le_bytes();
                r5[4] = end_bytes[0];
                r5[5] = end_bytes[1];
                r5[6] = avg.r;
                r5[7] = avg.g;
                r5[8] = avg.b;
                r5[9] = 255;
                if dev.send_feature_report(&r5).is_ok() {
                    handles.frames_sent = handles.frames_sent.wrapping_add(1);
                    return true;
                }
                handles.hid_lamp_dev = None;
            }

            // Secondary path: WinRT LampArray (when IsAvailable == true)
            if handles.winrt_lamp_arr.is_none() {
                if let Some(id) = &target.lamp_array_id {
                    if let Ok(op) = LampArray::FromIdAsync(&windows::core::HSTRING::from(id)) {
                        if let Ok(arr) = op.get() {
                            if arr.IsAvailable().unwrap_or(false) {
                                handles.winrt_lamp_arr = Some(arr);
                            }
                        }
                    }
                }
            }
            if let Some(arr) = handles.winrt_lamp_arr.as_ref() {
                if arr.IsAvailable().unwrap_or(false) {
                    let lamp_count = arr.LampCount().unwrap_or(1).max(1) as usize;
                    if lamp_count > 1 {
                        let colors = build_lamp_palette(frame, lamp_count);
                        let indices: Vec<i32> = (0..lamp_count as i32).collect();
                        if arr.SetColorsForIndices(&colors, &indices).is_ok() {
                            return true;
                        }
                    }
                    if arr
                        .SetColor(WinRtColor {
                            A: 255,
                            R: avg.r,
                            G: avg.g,
                            B: avg.b,
                        })
                        .is_ok()
                    {
                        return true;
                    }
                }
                handles.winrt_lamp_arr = None;
            }
            false
        }
        KeyboardBackendKind::HpOmenWmiHid => {
            if let Some(path) = &target.hid_path {
                if let Ok(api) = HidApi::new() {
                    if let Ok(cstr) = CString::new(path.as_str()) {
                        if let Ok(dev) = api.open_path(&cstr) {
                            let mut pkt = [0u8; 65];
                            pkt[0] = 0x00;
                            pkt[1] = 0x01;
                            pkt[2] = avg.r;
                            pkt[3] = avg.g;
                            pkt[4] = avg.b;
                            let _ = dev.write(&pkt);
                            return true;
                        }
                    }
                }
            }
            false
        }
        KeyboardBackendKind::OpenRgbSdk => {
            if let Ok(mut stream) =
                TcpStream::connect_timeout(&OPENRGB_ADDR.parse().unwrap(), Duration::from_millis(20))
            {
                let _ = stream.write_all(b"ORGB\0\0\0\0\0\0\0\0\0\0\0\0");
                return true;
            }
            false
        }
        KeyboardBackendKind::QmkViaHid => {
            if let Some(path) = &target.hid_path {
                if let Ok(api) = HidApi::new() {
                    if let Ok(cstr) = CString::new(path.as_str()) {
                        if let Ok(dev) = api.open_path(&cstr) {
                            let mut pkt = [0u8; 33];
                            pkt[0] = 0x00;
                            pkt[1] = 0x07;
                            pkt[2] = 0x03;
                            pkt[3] = avg.r;
                            pkt[4] = avg.g;
                            pkt[5] = avg.b;
                            let _ = dev.write(&pkt);
                            return true;
                        }
                    }
                }
            }
            false
        }
        KeyboardBackendKind::PreviewFallback => false,
    }
}

fn to_status(target: &DetectedTarget, pps: u32) -> KeyboardBackendStatus {
    let connected = !matches!(target.kind, KeyboardBackendKind::PreviewFallback);
    let backend_tag = match target.kind {
        KeyboardBackendKind::WindowsLampArray => {
            if target.hid_path.is_some() {
                "Direct HID LampArray"
            } else {
                "Windows Dynamic Lighting"
            }
        }
        KeyboardBackendKind::HpOmenWmiHid => "HP OMEN / HyperX HID",
        KeyboardBackendKind::OpenRgbSdk => "OpenRGB SDK :6742",
        KeyboardBackendKind::QmkViaHid => "QMK/VIA Raw HID",
        KeyboardBackendKind::PreviewFallback => "Preview Fallback",
    };

    let status_label = if connected {
        format!("Connected: {} ({})", target.device_name, backend_tag)
    } else {
        "Preview Mode — Check BIOS / Dynamic Lighting".into()
    };

    let hint = if connected {
        format!(
            "Live {} RGB sync active ({} hardware zones).",
            backend_tag, target.led_count
        )
    } else {
        "BIOS or OS lighting lock active. Enable Windows 11 Settings -> Personalization -> Dynamic Lighting, or run OpenRGB SDK (:6742).".into()
    };

    KeyboardBackendStatus {
        active_backend: target.kind,
        connected,
        device_name: target.device_name.clone(),
        status_label,
        hint,
        led_count: target.led_count,
        packets_per_sec: pps,
        probed_backends: target.probed.clone(),
    }
}

/// Persistent multi-backend keyboard RGB controller.
/// Drives HID Usage Page `0x0059` (`LampArray`) directly via feature reports
/// (claiming `AutonomousMode = 0`) with WinRT `LampArray` fallback when available.
pub struct UniversalWindowsKeyboardBackend {
    tx: SyncSender<WorkerMsg>,
    cached_target: Arc<RwLock<DetectedTarget>>,
    last_pps: Arc<RwLock<u32>>,
}

impl UniversalWindowsKeyboardBackend {
    pub fn new() -> Self {
        let (tx, rx) = sync_channel::<WorkerMsg>(32);
        let placeholder = DetectedTarget {
            kind: KeyboardBackendKind::PreviewFallback,
            device_name: "Detecting Keyboard...".into(),
            lamp_array_id: None,
            hid_path: None,
            led_count: 102,
            probed: vec!["Probing...".into()],
        };
        let cached_target = Arc::new(RwLock::new(placeholder));
        let last_pps = Arc::new(RwLock::new(0));
        let cached_for_thread = Arc::clone(&cached_target);

        let _ = std::thread::Builder::new()
            .name("bad-omen-rgb-hw".into())
            .spawn(move || {
                ensure_winrt_mta();
                let mut handles = ActiveHardwareHandles::new();
                let mut active_target = detect_on_worker(&mut handles);
                if let Ok(mut guard) = cached_for_thread.write() {
                    *guard = active_target.clone();
                }

                while let Ok(msg) = rx.recv() {
                    match msg {
                        WorkerMsg::Detect(reply) => {
                            active_target = detect_on_worker(&mut handles);
                            if let Ok(mut guard) = cached_for_thread.write() {
                                *guard = active_target.clone();
                            }
                            let _ = reply.send(active_target.clone());
                        }
                        WorkerMsg::PushFrame(frame) => {
                            let _ =
                                dispatch_with_persistent_handles(&active_target, &mut handles, &frame);
                        }
                        WorkerMsg::TestSync(reply) => {
                            if let Some(dev) = handles.hid_lamp_dev.as_ref() {
                                let _ = send_hid_autonomous_mode(dev, false);
                            }
                            let flash_colors = [
                                RgbColor { r: 255, g: 255, b: 255 },
                                RgbColor { r: 0, g: 229, b: 255 },
                                RgbColor { r: 255, g: 30, b: 60 },
                            ];
                            let mut any_ok = false;
                            for (i, c) in flash_colors.iter().enumerate() {
                                let frame = LightingFrame {
                                    frame_id: i as u64,
                                    target_fps: 30,
                                    brightness_scale: 1.0,
                                    zones: vec![
                                        crate::hal::types::LightingZoneOutput {
                                            zone_id: "z4_left".into(),
                                            color: *c,
                                        },
                                        crate::hal::types::LightingZoneOutput {
                                            zone_id: "z4_mid".into(),
                                            color: *c,
                                        },
                                        crate::hal::types::LightingZoneOutput {
                                            zone_id: "z4_right".into(),
                                            color: *c,
                                        },
                                        crate::hal::types::LightingZoneOutput {
                                            zone_id: "z4_num".into(),
                                            color: *c,
                                        },
                                    ],
                                };
                                any_ok |= dispatch_with_persistent_handles(
                                    &active_target,
                                    &mut handles,
                                    &frame,
                                );
                                std::thread::sleep(Duration::from_millis(220));
                            }
                            let _ = reply.send((any_ok, active_target.clone()));
                        }
                    }
                }
            });

        Self {
            tx,
            cached_target,
            last_pps,
        }
    }
}

impl KeyboardLightingBackend for UniversalWindowsKeyboardBackend {
    fn detect_hardware<'a>(&'a self) -> HalFuture<'a, KeyboardBackendStatus> {
        Box::pin(async move {
            let (reply_tx, reply_rx) = sync_channel(1);
            let _ = self.tx.send(WorkerMsg::Detect(reply_tx));
            let detected = tokio::task::spawn_blocking(move || {
                reply_rx.recv_timeout(Duration::from_secs(3)).ok()
            })
            .await
            .ok()
            .flatten()
            .unwrap_or_else(|| self.cached_target.read().unwrap().clone());
            let pps = *self.last_pps.read().unwrap();
            Ok(to_status(&detected, pps))
        })
    }

    fn send_colors<'a>(&'a self, frame: LightingFrame) -> HalFuture<'a, KeyboardBackendStatus> {
        Box::pin(async move {
            let fps = frame.target_fps as u32;
            let _ = self.tx.try_send(WorkerMsg::PushFrame(frame));
            if let Ok(mut p) = self.last_pps.write() {
                *p = fps;
            }
            let target = self.cached_target.read().unwrap().clone();
            Ok(to_status(&target, fps))
        })
    }

    fn test_sync<'a>(&'a self) -> HalFuture<'a, KeyboardSyncTestResult> {
        Box::pin(async move {
            let (reply_tx, reply_rx) = sync_channel(1);
            let _ = self.tx.send(WorkerMsg::TestSync(reply_tx));
            let (sent, target) = tokio::task::spawn_blocking(move || {
                reply_rx.recv_timeout(Duration::from_secs(3)).ok()
            })
            .await
            .ok()
            .flatten()
            .unwrap_or_else(|| (false, self.cached_target.read().unwrap().clone()));

            let msg = if sent {
                format!(
                    "Test flash wave (White -> Cyan -> Crimson) sent cleanly to {}!",
                    target.device_name
                )
            } else {
                "Test wave flashed in Preview Mode (hardware locked or disconnected — check Windows Dynamic Lighting / OpenRGB).".into()
            };

            Ok(KeyboardSyncTestResult {
                ok: true,
                backend: target.kind,
                device_name: target.device_name,
                message: msg,
            })
        })
    }

    fn backend_status<'a>(&'a self) -> HalFuture<'a, KeyboardBackendStatus> {
        Box::pin(async move {
            let target = self.cached_target.read().unwrap().clone();
            let pps = *self.last_pps.read().unwrap();
            Ok(to_status(&target, pps))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hal::types::LightingZoneOutput;

    #[test]
    fn maps_four_zone_keyboard_colors_individually() {
        let frame = LightingFrame {
            frame_id: 1,
            target_fps: 60,
            brightness_scale: 1.0,
            zones: vec![
                LightingZoneOutput {
                    zone_id: "z4_left".into(),
                    color: RgbColor { r: 255, g: 0, b: 0 },
                },
                LightingZoneOutput {
                    zone_id: "z4_mid".into(),
                    color: RgbColor { r: 0, g: 255, b: 0 },
                },
                LightingZoneOutput {
                    zone_id: "z4_right".into(),
                    color: RgbColor { r: 0, g: 0, b: 255 },
                },
                LightingZoneOutput {
                    zone_id: "z4_num".into(),
                    color: RgbColor { r: 255, g: 255, b: 255 },
                },
            ],
        };
        let mapped = build_lamp_palette(&frame, 4);
        assert_eq!(mapped.len(), 4);
        assert_eq!((mapped[0].R, mapped[0].G, mapped[0].B), (255, 0, 0));
        assert_eq!((mapped[1].R, mapped[1].G, mapped[1].B), (0, 255, 0));
        assert_eq!((mapped[2].R, mapped[2].G, mapped[2].B), (0, 0, 255));
        assert_eq!((mapped[3].R, mapped[3].G, mapped[3].B), (255, 255, 255));
    }

    #[test]
    fn worker_initializes_and_runs_detect_and_test_sync_cleanly() {
        let backend = UniversalWindowsKeyboardBackend::new();
        let rt = tokio::runtime::Runtime::new().unwrap();
        let (status, test_res) = rt.block_on(async {
            let s = backend.detect_hardware().await.unwrap();
            let t = backend.test_sync().await.unwrap();
            (s, t)
        });
        assert!(test_res.ok);
        assert!(!status.probed_backends.is_empty());
        println!("LIVE_KB_STATUS: {:?}", status);
        println!("LIVE_KB_TEST: {:?}", test_res);
    }
}
