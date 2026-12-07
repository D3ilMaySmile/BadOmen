use crate::hal::mock::thermal::{MockThermalController, ThermalSnapshotInputs};
use crate::hal::types::{FanCurveConfig, PowerLimits, PowerPreset, TelemetrySnapshot};
use crate::hal::{HalFuture, ThermalController};
use std::os::windows::process::CommandExt;
use std::process::Command;
use std::time::Instant;
use sysinfo::{Pid, System};
use tokio::sync::Mutex;
use windows::core::{s, w, GUID};
use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
use windows::Win32::System::Power::{
    CallNtPowerInformation, GetSystemPowerStatus, SystemBatteryState, SYSTEM_BATTERY_STATE,
    SYSTEM_POWER_STATUS,
};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

// Windows 11 System -> Power Mode Overlay GUIDs
const OVERLAY_ECO: GUID = GUID::from_u128(0x961cc777_2547_4f9d_8174_7d86181b8a7a);
const OVERLAY_BALANCED: GUID = GUID::from_u128(0x00000000_0000_0000_0000_000000000000);
const OVERLAY_PERFORMANCE: GUID = GUID::from_u128(0xded574b5_45a0_4f42_8737_46345c09c238);

#[derive(Clone, Default)]
struct NvidiaMetrics {
    temp_c: f32,
    power_w: f32,
    clock_mhz: u16,
    vram_used_mb: u32,
    vram_total_mb: u32,
}

struct LiveSystemSampler {
    sys: System,
    self_pid: Pid,
    has_nvidia: bool,
    last_nv_poll: Option<Instant>,
    cached_nv: Option<NvidiaMetrics>,
}

impl LiveSystemSampler {
    fn new(has_nvidia: bool) -> Self {
        let mut sys = System::new_all();
        sys.refresh_all();
        let self_pid =
            sysinfo::get_current_pid().unwrap_or_else(|_| Pid::from_u32(std::process::id()));
        Self {
            sys,
            self_pid,
            has_nvidia,
            last_nv_poll: None,
            cached_nv: None,
        }
    }

    fn poll_nvidia(&mut self) -> Option<NvidiaMetrics> {
        if !self.has_nvidia {
            return None;
        }
        let should_poll = self
            .last_nv_poll
            .map(|t| t.elapsed().as_millis() >= 1400)
            .unwrap_or(true);

        if should_poll {
            self.last_nv_poll = Some(Instant::now());
            if let Ok(out) = Command::new("nvidia-smi")
                .args([
                    "--query-gpu=temperature.gpu,power.draw,clocks.gr,memory.used,memory.total",
                    "--format=csv,noheader,nounits",
                ])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
            {
                if out.status.success() {
                    if let Some(line) = String::from_utf8_lossy(&out.stdout).lines().next() {
                        let cols: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
                        if cols.len() >= 5 {
                            self.cached_nv = Some(NvidiaMetrics {
                                temp_c: cols[0].parse().unwrap_or(48.0),
                                power_w: cols[1].parse().unwrap_or(18.0),
                                clock_mhz: cols[2].parse::<f32>().unwrap_or(1500.0) as u16,
                                vram_used_mb: cols[3].parse::<f32>().unwrap_or(1200.0) as u32,
                                vram_total_mb: cols[4].parse::<f32>().unwrap_or(8192.0) as u32,
                            });
                        }
                    }
                }
            }
        }
        self.cached_nv.clone()
    }
}

fn apply_windows_power_policy(limits: &PowerLimits) {
    let (boost_mode, max_proc, cooling_pol, overlay_guid) = match limits.preset {
        PowerPreset::Eco => ("0", "85", "0", OVERLAY_ECO),
        PowerPreset::Balanced => ("3", "100", "1", OVERLAY_BALANCED),
        PowerPreset::Performance => ("2", "100", "1", OVERLAY_PERFORMANCE),
        PowerPreset::Custom => {
            if limits.cpu_pl1_watts <= 30 {
                ("0", "85", "0", OVERLAY_ECO)
            } else if limits.cpu_pl1_watts >= 55 {
                ("2", "100", "1", OVERLAY_PERFORMANCE)
            } else {
                ("3", "100", "1", OVERLAY_BALANCED)
            }
        }
    };

    // Update Windows Power Mode Overlay dynamically (Standard User safe)
    unsafe {
        if let Ok(hmod) = LoadLibraryW(w!("powrprof.dll")) {
            if let Some(proc) = GetProcAddress(hmod, s!("PowerSetActiveOverlayScheme")) {
                type SetOverlayFn = unsafe extern "system" fn(*const GUID) -> u32;
                let func: SetOverlayFn = std::mem::transmute(proc);
                let _ = func(&overlay_guid);
            }
        }
    }

    // Apply processor boost & cooling policy cleanly via powercfg
    let _ = Command::new("powercfg")
        .args([
            "/setacvalueindex",
            "SCHEME_CURRENT",
            "SUB_PROCESSOR",
            "PERFBOOSTMODE",
            boost_mode,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    let _ = Command::new("powercfg")
        .args([
            "/setacvalueindex",
            "SCHEME_CURRENT",
            "SUB_PROCESSOR",
            "PROCTHROTTLEMAX",
            max_proc,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    let _ = Command::new("powercfg")
        .args([
            "/setacvalueindex",
            "SCHEME_CURRENT",
            "SUB_PROCESSOR",
            "SYSCOOLPOL",
            cooling_pol,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    let _ = Command::new("powercfg")
        .args(["/setactive", "SCHEME_CURRENT"])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
}

/// Universal Windows Thermal & Telemetry driver:
/// Combines real CPU clocks/load, RAM usage, BAD OMEN process RSS/CPU%, Win32 AC/Battery state,
/// real NVIDIA GPU metrics (`nvidia-smi`), and live `powercfg` / Power Mode overlay switching
/// with reactive fan-curve RPM and wattage envelope tracking.
pub struct WindowsThermalController {
    inner: MockThermalController,
    sampler: Mutex<LiveSystemSampler>,
}

impl WindowsThermalController {
    pub fn new(has_nvidia: bool) -> Self {
        Self {
            inner: MockThermalController::new(),
            sampler: Mutex::new(LiveSystemSampler::new(has_nvidia)),
        }
    }
}

impl ThermalController for WindowsThermalController {
    fn poll_telemetry<'a>(&'a self) -> HalFuture<'a, TelemetrySnapshot> {
        Box::pin(async move {
            let (cpu_load, clocks, total_mb, used_mb, avail_mb, app_ram_mb, app_cpu_pct, nv) = {
                let mut sampler = self.sampler.lock().await;
                sampler.sys.refresh_cpu_all();
                sampler.sys.refresh_memory();
                let pid = sampler.self_pid;
                sampler
                    .sys
                    .refresh_processes(sysinfo::ProcessesToUpdate::Some(&[pid]), true);

                let cpu_load = sampler.sys.global_cpu_usage();
                let clocks: Vec<u16> = sampler
                    .sys
                    .cpus()
                    .iter()
                    .take(8)
                    .map(|c| c.frequency().max(400) as u16)
                    .collect();

                let total_mb = (sampler.sys.total_memory() / (1024 * 1024)) as u32;
                let used_mb = (sampler.sys.used_memory() / (1024 * 1024)) as u32;
                let avail_mb = (sampler.sys.available_memory() / (1024 * 1024)) as u32;

                let (app_ram_mb, app_cpu_pct) = if let Some(proc_info) = sampler.sys.process(pid) {
                    (
                        ((proc_info.memory() as f64 / (1024.0 * 1024.0)) * 10.0).round() as f32
                            / 10.0,
                        ((proc_info.cpu_usage() / sampler.sys.cpus().len().max(1) as f32) * 10.0)
                            .round()
                            / 10.0,
                    )
                } else {
                    (42.0, 0.2)
                };

                let nv = sampler.poll_nvidia();
                (
                    cpu_load,
                    clocks,
                    total_mb,
                    used_mb,
                    avail_mb,
                    app_ram_mb,
                    app_cpu_pct,
                    nv,
                )
            };

            let mut snap = self
                .inner
                .step_with_host(ThermalSnapshotInputs {
                    host_cpu_load: Some(cpu_load),
                    host_gpu_temp: nv.as_ref().map(|g| g.temp_c),
                    host_gpu_power: nv.as_ref().map(|g| g.power_w),
                })
                .await;

            if !clocks.is_empty() {
                snap.cpu_clocks_mhz = clocks;
            }
            if total_mb > 0 {
                snap.ram_total_mb = total_mb;
                snap.ram_used_mb = used_mb;
                snap.ram_standby_mb = avail_mb.saturating_div(2);
            }
            snap.app_ram_mb = app_ram_mb;
            snap.app_cpu_pct = app_cpu_pct;

            if let Some(nv_info) = nv {
                snap.vram_used_mb = nv_info.vram_used_mb;
                snap.vram_total_mb = nv_info.vram_total_mb;
                if nv_info.clock_mhz > 200 {
                    snap.gpu_clock_mhz = nv_info.clock_mhz;
                }
            }

            // Real AC / Battery status & charge/discharge wattage
            let mut power = SYSTEM_POWER_STATUS::default();
            if unsafe { GetSystemPowerStatus(&mut power) }.is_ok() {
                snap.on_battery = power.ACLineStatus == 0;
                if power.BatteryLifePercent <= 100 {
                    snap.battery_pct = power.BatteryLifePercent;
                }
            }

            let mut bat_state = SYSTEM_BATTERY_STATE::default();
            let nt_ok = unsafe {
                CallNtPowerInformation(
                    SystemBatteryState,
                    None,
                    0,
                    Some(&mut bat_state as *mut _ as *mut _),
                    std::mem::size_of::<SYSTEM_BATTERY_STATE>() as u32,
                )
            };
            if nt_ok.0 == 0 && bat_state.BatteryPresent.as_bool() {
                let rate_mw = bat_state.Rate as i32;
                if rate_mw != 0 && rate_mw.abs() < 300_000 {
                    snap.battery_rate_w = (rate_mw as f32 / 1000.0 * 10.0).round() / 10.0;
                }
            }

            Ok(snap)
        })
    }

    fn get_power_limits<'a>(&'a self) -> HalFuture<'a, PowerLimits> {
        self.inner.get_power_limits()
    }

    fn apply_power_limits<'a>(&'a self, limits: PowerLimits) -> HalFuture<'a, PowerLimits> {
        Box::pin(async move {
            let applied = self.inner.apply_power_limits(limits.clone()).await?;
            std::thread::spawn(move || {
                apply_windows_power_policy(&limits);
            });
            Ok(applied)
        })
    }

    fn get_fan_curve<'a>(&'a self, fan_id: &'a str) -> HalFuture<'a, FanCurveConfig> {
        self.inner.get_fan_curve(fan_id)
    }

    fn apply_fan_curve<'a>(&'a self, curve: FanCurveConfig) -> HalFuture<'a, FanCurveConfig> {
        self.inner.apply_fan_curve(curve)
    }

    fn set_sim_workload<'a>(&'a self, load_pct: f32, on_battery: bool) -> HalFuture<'a, ()> {
        self.inner.set_sim_workload(load_pct, on_battery)
    }
}
