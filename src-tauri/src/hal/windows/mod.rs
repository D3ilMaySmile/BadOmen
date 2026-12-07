pub mod display_mux;
pub mod keyboard_rgb;
pub mod omen_wmi_hid;
pub mod proc_watcher;
pub mod thermal_lhm;
pub mod tuning_msr;
pub mod wfp_qos;

use super::{HalBackendKind, HalRegistry};
use crate::hal::types::{HardwareCapabilities, SystemHardwareInfo};
use std::os::windows::process::CommandExt;
use std::process::Command;
use std::sync::Arc;
use sysinfo::System;
use windows::core::w;
use windows::Win32::System::Registry::{
    RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_LOCAL_MACHINE, KEY_READ, REG_SZ,
};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn read_hklm_string(subkey: windows::core::PCWSTR, value_name: windows::core::PCWSTR) -> Option<String> {
    unsafe {
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(HKEY_LOCAL_MACHINE, subkey, 0, KEY_READ, &mut hkey).is_err() {
            return None;
        }
        let mut buf = [0u16; 256];
        let mut bytes = (buf.len() * 2) as u32;
        let mut kind = REG_SZ.0;
        let ok = RegQueryValueExW(
            hkey,
            value_name,
            None,
            Some(&mut kind as *mut u32 as *mut _),
            Some(buf.as_mut_ptr() as *mut u8),
            Some(&mut bytes),
        )
        .is_ok();
        let _ = RegCloseKey(hkey);
        if !ok || bytes < 2 {
            return None;
        }
        let len = (bytes as usize / 2).min(buf.len());
        let s = String::from_utf16_lossy(&buf[..len])
            .trim_end_matches('\0')
            .trim()
            .to_string();
        if s.is_empty() { None } else { Some(s) }
    }
}

fn detect_gpu_name() -> (String, bool) {
    if let Ok(out) = Command::new("nvidia-smi")
        .args(["--query-gpu=name", "--format=csv,noheader"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        if out.status.success() {
            let line = String::from_utf8_lossy(&out.stdout)
                .lines()
                .next()
                .unwrap_or("")
                .trim()
                .to_string();
            if !line.is_empty() {
                return (line, true);
            }
        }
    }

    let fallback = read_hklm_string(
        w!("SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0000"),
        w!("DriverDesc"),
    )
    .unwrap_or_else(|| "Windows Integrated / Display Adapter".into());
    (fallback, false)
}

/// Always initializes the universal Windows Hybrid HAL so BAD OMEN runs cleanly on ANY
/// Windows 10/11 laptop (HP OMEN, ASUS, Lenovo, Dell, MSI, etc.), unlocking native
/// OpenRGB/HID/NVIDIA/Win32 capabilities dynamically based on detected hardware.
pub fn create_windows_hal() -> HalRegistry {
    let mut sys = System::new_all();
    sys.refresh_cpu_all();
    sys.refresh_memory();

    let manufacturer = read_hklm_string(
        w!("HARDWARE\\DESCRIPTION\\System\\BIOS"),
        w!("SystemManufacturer"),
    )
    .unwrap_or_else(|| "Generic Windows PC".into());

    let model = read_hklm_string(
        w!("HARDWARE\\DESCRIPTION\\System\\BIOS"),
        w!("SystemProductName"),
    )
    .unwrap_or_else(|| "Laptop Workstation".into());

    let cpu_name = sys
        .cpus()
        .first()
        .map(|c| c.brand().trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "x64 Processor".into());

    let core_count = sys.cpus().len().max(1);
    let ram_total_mb = (sys.total_memory() / (1024 * 1024)) as u32;
    let (gpu_name, has_nvidia) = detect_gpu_name();
    let has_omen_or_openrgb = omen_wmi_hid::probe_omen_wmi_or_hid();
    let has_openrgb = omen_wmi_hid::probe_openrgb_tcp();
    let panel_resolution = display_mux::query_panel_resolution();
    let supported_hz = display_mux::query_supported_refresh_rates();

    let hardware_info = SystemHardwareInfo {
        backend: HalBackendKind::WindowsNative,
        manufacturer,
        model,
        cpu_name,
        gpu_name,
        core_count,
        ram_total_mb,
        panel_resolution,
        supported_refresh_rates: supported_hz,
        capabilities: HardwareCapabilities {
            omen_hid_or_wmi: has_omen_or_openrgb,
            openrgb_sdk: has_openrgb,
            nvidia_smi: has_nvidia,
            win32_battery: true,
            win32_display_hz: true,
            win32_process_watcher: true,
            win32_high_res_timer: true,
        },
    };

    HalRegistry {
        backend: HalBackendKind::WindowsNative,
        hardware_info,
        lighting: Arc::new(omen_wmi_hid::WindowsOmenLightingDriver::new()),
        keyboard_rgb: Arc::new(keyboard_rgb::UniversalWindowsKeyboardBackend::new()),
        thermal: Arc::new(thermal_lhm::WindowsThermalController::new(has_nvidia)),
        tuner: Arc::new(tuning_msr::WindowsPowerTuner::new()),
        mux: Arc::new(display_mux::WindowsDisplayMux::new()),
        network: Arc::new(wfp_qos::WindowsWfpShaper::new()),
        watcher: Arc::new(proc_watcher::WindowsProcessWatcher::new()),
    }
}
