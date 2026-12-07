pub mod lighting;
pub mod mux;
pub mod network;
pub mod power;
pub mod thermal;
pub mod watcher;

use super::{HalBackendKind, HalRegistry};
use crate::hal::types::{HardwareCapabilities, SystemHardwareInfo};
use std::sync::Arc;

pub fn create_mock_hal() -> HalRegistry {
    HalRegistry {
        backend: HalBackendKind::Mock,
        hardware_info: SystemHardwareInfo {
            backend: HalBackendKind::Mock,
            manufacturer: "HP HyperX OMEN".into(),
            model: "OMEN 15-gb0xxx".into(),
            cpu_name: "AMD Ryzen 7 260 w/ Radeon 780M Graphics".into(),
            gpu_name: "NVIDIA GeForce RTX 5050 Laptop GPU (8 GB)".into(),
            core_count: 16,
            ram_total_mb: 24576,
            panel_resolution: "2560x1600 (2.5K)".into(),
            supported_refresh_rates: vec![60, 120, 180],
            capabilities: HardwareCapabilities {
                omen_hid_or_wmi: false,
                openrgb_sdk: false,
                nvidia_smi: false,
                win32_battery: false,
                win32_display_hz: false,
                win32_process_watcher: false,
                win32_high_res_timer: false,
            },
        },
        lighting: Arc::new(lighting::MockLightingDriver::new()),
        keyboard_rgb: Arc::new(lighting::MockKeyboardLightingBackend::new()),
        thermal: Arc::new(thermal::MockThermalController::new()),
        tuner: Arc::new(power::MockPowerTuner::new()),
        mux: Arc::new(mux::MockDisplayMux::new()),
        network: Arc::new(network::MockNetworkShaper::new()),
        watcher: Arc::new(watcher::MockProcessWatcher::new()),
    }
}
