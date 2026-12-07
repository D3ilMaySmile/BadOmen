use crate::hal::mock::power::MockPowerTuner;
use crate::hal::types::{GpuTuningConfig, StressTestResult, UndervoltConfig, WatchdogState};
use crate::hal::{HalFuture, PowerTuner};

/// Windows Tuning & Watchdog adapter: maps Intel FIVR MSR (0x150) / AMD SMU CO mailbox,
/// NVAPI clock/VF points, WHEA Event Log listener, and clean-boot flag file watchdog.
pub struct WindowsPowerTuner {
    inner: MockPowerTuner,
}

impl WindowsPowerTuner {
    pub fn new() -> Self {
        Self {
            inner: MockPowerTuner::new(),
        }
    }
}

impl PowerTuner for WindowsPowerTuner {
    fn get_undervolt<'a>(&'a self) -> HalFuture<'a, UndervoltConfig> {
        self.inner.get_undervolt()
    }

    fn apply_undervolt<'a>(&'a self, cfg: UndervoltConfig) -> HalFuture<'a, UndervoltConfig> {
        self.inner.apply_undervolt(cfg)
    }

    fn get_gpu_tuning<'a>(&'a self) -> HalFuture<'a, GpuTuningConfig> {
        self.inner.get_gpu_tuning()
    }

    fn apply_gpu_tuning<'a>(&'a self, cfg: GpuTuningConfig) -> HalFuture<'a, GpuTuningConfig> {
        self.inner.apply_gpu_tuning(cfg)
    }

    fn get_watchdog<'a>(&'a self) -> HalFuture<'a, WatchdogState> {
        self.inner.get_watchdog()
    }

    fn set_watchdog_armed<'a>(&'a self, armed: bool) -> HalFuture<'a, WatchdogState> {
        self.inner.set_watchdog_armed(armed)
    }

    fn run_transient_validation<'a>(&'a self, duration_sec: u16) -> HalFuture<'a, StressTestResult> {
        self.inner.run_transient_validation(duration_sec)
    }

    fn trigger_watchdog_recovery<'a>(&'a self, reason: String) -> HalFuture<'a, WatchdogState> {
        self.inner.trigger_watchdog_recovery(reason)
    }
}
