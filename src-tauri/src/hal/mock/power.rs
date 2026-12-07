use crate::hal::types::{
    CpuVendorMode, GpuTuningConfig, StressTestResult, UndervoltConfig, VfPoint, WatchdogState,
};
use crate::hal::{HalError, HalFuture, PowerTuner};
use tokio::sync::RwLock;

struct TunerState {
    undervolt: UndervoltConfig,
    gpu: GpuTuningConfig,
    watchdog: WatchdogState,
}

pub struct MockPowerTuner {
    state: RwLock<TunerState>,
}

impl MockPowerTuner {
    pub fn new() -> Self {
        Self {
            state: RwLock::new(TunerState {
                undervolt: UndervoltConfig {
                    vendor_mode: CpuVendorMode::AmdCurveOptimizer,
                    sync_all_cores: true,
                    global_offset_mv: -20,
                    per_core_offsets_mv: vec![-20; 8],
                },
                gpu: GpuTuningConfig {
                    core_offset_mhz: 120,
                    vram_offset_mhz: 450,
                    vf_lock_enabled: false,
                    locked_voltage_mv: 935,
                    locked_freq_mhz: 2535,
                    vf_curve: vec![
                        VfPoint { voltage_mv: 725, frequency_mhz: 1410 },
                        VfPoint { voltage_mv: 800, frequency_mhz: 1860 },
                        VfPoint { voltage_mv: 875, frequency_mhz: 2235 },
                        VfPoint { voltage_mv: 935, frequency_mhz: 2535 },
                        VfPoint { voltage_mv: 1000, frequency_mhz: 2670 },
                        VfPoint { voltage_mv: 1065, frequency_mhz: 2745 },
                    ],
                },
                watchdog: WatchdogState {
                    armed: true,
                    boot_flag_dirty: false,
                    last_recovery_reason: None,
                    whea_correctable_count: 0,
                    whea_uncorrectable_count: 0,
                },
            }),
        }
    }
}

impl PowerTuner for MockPowerTuner {
    fn get_undervolt<'a>(&'a self) -> HalFuture<'a, UndervoltConfig> {
        Box::pin(async move { Ok(self.state.read().await.undervolt.clone()) })
    }

    fn apply_undervolt<'a>(&'a self, cfg: UndervoltConfig) -> HalFuture<'a, UndervoltConfig> {
        Box::pin(async move {
            if cfg.global_offset_mv < -200 || cfg.global_offset_mv > 50 {
                return Err(HalError::InvalidParameter("Undervolt offset out of [-200, +50] mV range".into()));
            }
            let mut guard = self.state.write().await;
            guard.undervolt = cfg.clone();
            Ok(cfg)
        })
    }

    fn get_gpu_tuning<'a>(&'a self) -> HalFuture<'a, GpuTuningConfig> {
        Box::pin(async move { Ok(self.state.read().await.gpu.clone()) })
    }

    fn apply_gpu_tuning<'a>(&'a self, cfg: GpuTuningConfig) -> HalFuture<'a, GpuTuningConfig> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            guard.gpu = cfg.clone();
            Ok(cfg)
        })
    }

    fn get_watchdog<'a>(&'a self) -> HalFuture<'a, WatchdogState> {
        Box::pin(async move { Ok(self.state.read().await.watchdog.clone()) })
    }

    fn set_watchdog_armed<'a>(&'a self, armed: bool) -> HalFuture<'a, WatchdogState> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            guard.watchdog.armed = armed;
            Ok(guard.watchdog.clone())
        })
    }

    fn run_transient_validation<'a>(&'a self, duration_sec: u16) -> HalFuture<'a, StressTestResult> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            let aggressive_uv = guard.undervolt.global_offset_mv < -145;
            let aggressive_oc = guard.gpu.core_offset_mhz > 240;
            let whea = if aggressive_uv { 3 } else { 0 };
            guard.watchdog.whea_correctable_count += whea;

            let passed = !aggressive_uv && !aggressive_oc;
            Ok(StressTestResult {
                passed,
                duration_sec,
                peak_temp_c: if aggressive_uv { 86.2 } else { 89.4 },
                whea_errors_detected: whea,
                notes: if passed {
                    "AVX2 + GPU transient load passed with zero WHEA errors.".into()
                } else {
                    "Instability detected under transient Vdroop — reduce negative offset.".into()
                },
            })
        })
    }

    fn trigger_watchdog_recovery<'a>(&'a self, reason: String) -> HalFuture<'a, WatchdogState> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            guard.undervolt.global_offset_mv = 0;
            guard.undervolt.per_core_offsets_mv.fill(0);
            guard.gpu.core_offset_mhz = 0;
            guard.gpu.vram_offset_mhz = 0;
            guard.gpu.vf_lock_enabled = false;
            guard.watchdog.boot_flag_dirty = false;
            guard.watchdog.last_recovery_reason = Some(reason);
            Ok(guard.watchdog.clone())
        })
    }
}
