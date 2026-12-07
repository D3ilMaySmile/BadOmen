pub mod mock;
pub mod types;
#[cfg(target_os = "windows")]
pub mod windows;

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use thiserror::Error;
use types::*;

pub type HalFuture<'a, T> = Pin<Box<dyn Future<Output = Result<T, HalError>> + Send + 'a>>;

#[derive(Debug, Error)]
pub enum HalError {
    #[error("Hardware interface unavailable: {0}")]
    Unavailable(String),
    #[error("Invalid hardware parameter: {0}")]
    InvalidParameter(String),
    #[error("Driver I/O failure: {0}")]
    Io(String),
    #[error("Safety watchdog blocked operation: {0}")]
    SafetyTrip(String),
}

/// Hardware abstraction for HP OMEN WMI/HID lighting and OpenRGB SDK devices.
pub trait LightingDriver: Send + Sync {
    fn push_frame<'a>(&'a self, frame: LightingFrame) -> HalFuture<'a, LightingDriverStatus>;
    fn set_battery_dim_rule<'a>(&'a self, dim_pct: u8, disable_on_battery: bool) -> HalFuture<'a, ()>;
    fn status<'a>(&'a self) -> HalFuture<'a, LightingDriverStatus>;
}

/// Unified multi-backend keyboard RGB driver supporting Windows 11 LampArray,
/// HP OMEN WMI/HID, OpenRGB SDK, QMK/VIA Raw HID, and Safe Preview Fallback.
pub trait KeyboardLightingBackend: Send + Sync {
    fn detect_hardware<'a>(&'a self) -> HalFuture<'a, KeyboardBackendStatus>;
    fn send_colors<'a>(&'a self, frame: LightingFrame) -> HalFuture<'a, KeyboardBackendStatus>;
    fn test_sync<'a>(&'a self) -> HalFuture<'a, KeyboardSyncTestResult>;
    fn backend_status<'a>(&'a self) -> HalFuture<'a, KeyboardBackendStatus>;
}

/// Hardware abstraction for thermal sensor polling, power limits (PL1/PL2/Tau/TGP), and fan curves.
pub trait ThermalController: Send + Sync {
    fn poll_telemetry<'a>(&'a self) -> HalFuture<'a, TelemetrySnapshot>;
    fn get_power_limits<'a>(&'a self) -> HalFuture<'a, PowerLimits>;
    fn apply_power_limits<'a>(&'a self, limits: PowerLimits) -> HalFuture<'a, PowerLimits>;
    fn get_fan_curve<'a>(&'a self, fan_id: &'a str) -> HalFuture<'a, FanCurveConfig>;
    fn apply_fan_curve<'a>(&'a self, curve: FanCurveConfig) -> HalFuture<'a, FanCurveConfig>;
    fn set_sim_workload<'a>(&'a self, load_pct: f32, on_battery: bool) -> HalFuture<'a, ()>;
}

/// Hardware abstraction for CPU undervolting (MSR/CO), GPU V/F tuning, AVX2 verification, and boot watchdog.
pub trait PowerTuner: Send + Sync {
    fn get_undervolt<'a>(&'a self) -> HalFuture<'a, UndervoltConfig>;
    fn apply_undervolt<'a>(&'a self, cfg: UndervoltConfig) -> HalFuture<'a, UndervoltConfig>;
    fn get_gpu_tuning<'a>(&'a self) -> HalFuture<'a, GpuTuningConfig>;
    fn apply_gpu_tuning<'a>(&'a self, cfg: GpuTuningConfig) -> HalFuture<'a, GpuTuningConfig>;
    fn get_watchdog<'a>(&'a self) -> HalFuture<'a, WatchdogState>;
    fn set_watchdog_armed<'a>(&'a self, armed: bool) -> HalFuture<'a, WatchdogState>;
    fn run_transient_validation<'a>(&'a self, duration_sec: u16) -> HalFuture<'a, StressTestResult>;
    fn trigger_watchdog_recovery<'a>(&'a self, reason: String) -> HalFuture<'a, WatchdogState>;
}

/// Hardware abstraction for GPU MUX signal routing, refresh automation, overdrive, and gamut clamping.
pub trait DisplayMux: Send + Sync {
    fn get_display_config<'a>(&'a self) -> HalFuture<'a, DisplayConfig>;
    fn set_mux_mode<'a>(&'a self, mode: MuxMode) -> HalFuture<'a, DisplayConfig>;
    fn apply_panel_controls<'a>(
        &'a self,
        ac_refresh_hz: u16,
        battery_refresh_hz: u16,
        auto_switch_battery_hz: bool,
        overdrive: OverdriveLevel,
        color_gamut: ColorGamut,
    ) -> HalFuture<'a, DisplayConfig>;
    fn notify_power_source<'a>(&'a self, on_battery: bool) -> HalFuture<'a, DisplayConfig>;
}

/// Hardware abstraction for Windows Filtering Platform (WFP) QoS shaping and dual-NIC split routing.
pub trait NetworkShaper: Send + Sync {
    fn get_rules<'a>(&'a self) -> HalFuture<'a, (NicSplitConfig, Vec<QosProcessRule>)>;
    fn set_split_config<'a>(&'a self, config: NicSplitConfig) -> HalFuture<'a, NicSplitConfig>;
    fn upsert_rule<'a>(&'a self, rule: QosProcessRule) -> HalFuture<'a, Vec<QosProcessRule>>;
}

/// Hardware abstraction for foreground `.exe` watching, reversible service suspension, and memory hygiene.
pub trait ProcessWatcher: Send + Sync {
    fn current_foreground<'a>(&'a self) -> HalFuture<'a, Option<ForegroundProcessEvent>>;
    fn simulate_foreground<'a>(&'a self, exe_name: Option<String>) -> HalFuture<'a, Option<ForegroundProcessEvent>>;
    fn get_boost_state<'a>(&'a self) -> HalFuture<'a, BoostState>;
    fn engage_boost<'a>(&'a self, enabled: bool) -> HalFuture<'a, BoostState>;
    fn set_high_res_timer<'a>(&'a self, enabled: bool) -> HalFuture<'a, BoostState>;
    fn purge_standby_ram<'a>(&'a self) -> HalFuture<'a, BoostState>;
    fn clean_shader_cache<'a>(&'a self) -> HalFuture<'a, BoostState>;
}

/// Unified container holding active HAL driver implementations and detected system hardware info.
pub struct HalRegistry {
    pub backend: HalBackendKind,
    pub hardware_info: SystemHardwareInfo,
    pub lighting: Arc<dyn LightingDriver>,
    pub keyboard_rgb: Arc<dyn KeyboardLightingBackend>,
    pub thermal: Arc<dyn ThermalController>,
    pub tuner: Arc<dyn PowerTuner>,
    pub mux: Arc<dyn DisplayMux>,
    pub network: Arc<dyn NetworkShaper>,
    pub watcher: Arc<dyn ProcessWatcher>,
}

impl HalRegistry {
    pub fn new(prefer_mock: bool) -> Self {
        #[cfg(target_os = "windows")]
        if !prefer_mock {
            return windows::create_windows_hal();
        }
        let _ = prefer_mock;
        mock::create_mock_hal()
    }
}
