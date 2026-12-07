use crate::hal::types::{
    KeyboardBackendKind, KeyboardBackendStatus, KeyboardSyncTestResult, LightingDeviceInfo,
    LightingDriverStatus, LightingFrame,
};
use crate::hal::{HalFuture, KeyboardLightingBackend, LightingDriver};
use tokio::sync::RwLock;

struct LightingState {
    dim_pct: u8,
    disable_on_battery: bool,
    status: LightingDriverStatus,
}

pub fn default_preview_kb_status() -> KeyboardBackendStatus {
    KeyboardBackendStatus {
        active_backend: KeyboardBackendKind::PreviewFallback,
        connected: false,
        device_name: "HyperX OMEN 15 Keyboard (Preview)".into(),
        status_label: "Preview Mode — Check BIOS / Dynamic Lighting".into(),
        hint: "Enable Windows 11 Settings -> Personalization -> Dynamic Lighting, or start OpenRGB SDK (:6742) for live physical key control.".into(),
        led_count: 102,
        packets_per_sec: 0,
        probed_backends: vec![
            "1. Windows 11 LampArray (not active)".into(),
            "2. HP OMEN WMI / USB HID (locked/unavailable)".into(),
            "3. OpenRGB SDK (:6742) & QMK/VIA (offline)".into(),
            "4. Safe Preview Fallback (active)".into(),
        ],
    }
}

pub struct MockLightingDriver {
    state: RwLock<LightingState>,
}

impl MockLightingDriver {
    pub fn new() -> Self {
        Self {
            state: RwLock::new(LightingState {
                dim_pct: 35,
                disable_on_battery: false,
                status: LightingDriverStatus {
                    active_fps: 60,
                    packets_per_sec: 120,
                    bytes_per_sec: 120 * 320,
                    battery_dim_applied: false,
                    openrgb_connected: false,
                    keyboard_backend: default_preview_kb_status(),
                    devices: vec![
                        LightingDeviceInfo {
                            id: "omen-kb-perkey".into(),
                            name: "HyperX OMEN 15 Per-Key Matrix".into(),
                            protocol: "HID / Dynamic Lighting".into(),
                            led_count: 102,
                            connected: true,
                        },
                        LightingDeviceInfo {
                            id: "omen-lightbar".into(),
                            name: "Chassis Light Bar & Lid Emblem".into(),
                            protocol: "HP OMEN BIOS WMI".into(),
                            led_count: 13,
                            connected: true,
                        },
                        LightingDeviceInfo {
                            id: "openrgb-ext".into(),
                            name: "External Mechanical / OpenRGB".into(),
                            protocol: "OpenRGB SDK / QMK VIA".into(),
                            led_count: 68,
                            connected: false,
                        },
                    ],
                },
            }),
        }
    }
}

impl LightingDriver for MockLightingDriver {
    fn push_frame<'a>(&'a self, frame: LightingFrame) -> HalFuture<'a, LightingDriverStatus> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            let total_bytes = frame.zones.len() * 3 + 16;
            guard.status.active_fps = frame.target_fps;
            guard.status.packets_per_sec = frame.target_fps as u32 * 2;
            guard.status.bytes_per_sec = total_bytes as u32 * frame.target_fps as u32;
            guard.status.battery_dim_applied = frame.brightness_scale < 0.99;
            guard.status.keyboard_backend.packets_per_sec = frame.target_fps as u32;
            Ok(guard.status.clone())
        })
    }

    fn set_battery_dim_rule<'a>(&'a self, dim_pct: u8, disable_on_battery: bool) -> HalFuture<'a, ()> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            guard.dim_pct = dim_pct.min(100);
            guard.disable_on_battery = disable_on_battery;
            Ok(())
        })
    }

    fn status<'a>(&'a self) -> HalFuture<'a, LightingDriverStatus> {
        Box::pin(async move { Ok(self.state.read().await.status.clone()) })
    }
}

pub struct MockKeyboardLightingBackend {
    status: RwLock<KeyboardBackendStatus>,
}

impl MockKeyboardLightingBackend {
    pub fn new() -> Self {
        Self {
            status: RwLock::new(default_preview_kb_status()),
        }
    }
}

impl KeyboardLightingBackend for MockKeyboardLightingBackend {
    fn detect_hardware<'a>(&'a self) -> HalFuture<'a, KeyboardBackendStatus> {
        Box::pin(async move { Ok(self.status.read().await.clone()) })
    }

    fn send_colors<'a>(&'a self, frame: LightingFrame) -> HalFuture<'a, KeyboardBackendStatus> {
        Box::pin(async move {
            let mut s = self.status.write().await;
            s.packets_per_sec = frame.target_fps as u32;
            Ok(s.clone())
        })
    }

    fn test_sync<'a>(&'a self) -> HalFuture<'a, KeyboardSyncTestResult> {
        Box::pin(async move {
            let s = self.status.read().await;
            Ok(KeyboardSyncTestResult {
                ok: true,
                backend: s.active_backend,
                device_name: s.device_name.clone(),
                message: "Preview test flash triggered on studio canvas (hardware in preview fallback).".into(),
            })
        })
    }

    fn backend_status<'a>(&'a self) -> HalFuture<'a, KeyboardBackendStatus> {
        Box::pin(async move { Ok(self.status.read().await.clone()) })
    }
}
