use crate::hal::types::{FanCurveConfig, FanPoint, PowerLimits, PowerPreset, TelemetrySnapshot};
use crate::hal::{HalError, HalFuture, ThermalController};
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::RwLock;

pub struct ThermalSnapshotInputs {
    pub host_cpu_load: Option<f32>,
    pub host_gpu_temp: Option<f32>,
    pub host_gpu_power: Option<f32>,
}

struct ThermalState {
    limits: PowerLimits,
    cpu_curve: FanCurveConfig,
    gpu_curve: FanCurveConfig,
    custom_cpu_curve: bool,
    custom_gpu_curve: bool,
    cpu_temp_c: f32,
    gpu_temp_c: f32,
    cpu_fan_duty_pct: f32,
    gpu_fan_duty_pct: f32,
    sim_load_pct: f32,
    on_battery: bool,
    battery_pct: u8,
    tick_counter: u64,
}

pub struct MockThermalController {
    state: RwLock<ThermalState>,
}

impl MockThermalController {
    pub fn new() -> Self {
        Self {
            state: RwLock::new(ThermalState {
                limits: PowerLimits {
                    preset: PowerPreset::Balanced,
                    cpu_pl1_watts: 45,
                    cpu_pl2_watts: 65,
                    turbo_tau_sec: 28,
                    gpu_tgp_watts: 100,
                    gpu_dynamic_boost_watts: 15,
                    thermal_throttle_c: 95,
                },
                cpu_curve: FanCurveConfig {
                    fan_id: "cpu".into(),
                    points: vec![
                        FanPoint { temp_c: 40, duty_pct: 0 },
                        FanPoint { temp_c: 52, duty_pct: 28 },
                        FanPoint { temp_c: 65, duty_pct: 48 },
                        FanPoint { temp_c: 78, duty_pct: 74 },
                        FanPoint { temp_c: 90, duty_pct: 100 },
                    ],
                    hysteresis_c: 3,
                    spin_up_delay_ms: 800,
                    zero_rpm_enabled: true,
                    zero_rpm_cutoff_c: 46,
                },
                gpu_curve: FanCurveConfig {
                    fan_id: "gpu".into(),
                    points: vec![
                        FanPoint { temp_c: 42, duty_pct: 0 },
                        FanPoint { temp_c: 55, duty_pct: 32 },
                        FanPoint { temp_c: 68, duty_pct: 56 },
                        FanPoint { temp_c: 80, duty_pct: 82 },
                        FanPoint { temp_c: 88, duty_pct: 100 },
                    ],
                    hysteresis_c: 3,
                    spin_up_delay_ms: 600,
                    zero_rpm_enabled: true,
                    zero_rpm_cutoff_c: 48,
                },
                custom_cpu_curve: false,
                custom_gpu_curve: false,
                cpu_temp_c: 51.4,
                gpu_temp_c: 46.8,
                cpu_fan_duty_pct: 28.0,
                gpu_fan_duty_pct: 28.0,
                sim_load_pct: 12.0,
                on_battery: false,
                battery_pct: 92,
                tick_counter: 0,
            }),
        }
    }

    pub async fn step_with_host(&self, inputs: ThermalSnapshotInputs) -> TelemetrySnapshot {
        let mut s = self.state.write().await;
        s.tick_counter += 1;
        let phase = (s.tick_counter as f32 * 0.35).sin();

        // Combine actual OS CPU% with explicit simulation workload if raised above idle baseline
        let host_load = inputs.host_cpu_load.unwrap_or(16.0).clamp(1.0, 100.0);
        let effective_load = if s.sim_load_pct > 25.0 {
            s.sim_load_pct.max(host_load)
        } else {
            host_load
        };
        let load_frac = (effective_load / 100.0).clamp(0.03, 1.0);
        let power_scale = if s.on_battery { 0.45 } else { 1.0 };

        // Preset readiness floor guarantees switching Eco -> Balanced -> Performance alters wattage visibly even at low idle
        let idle_floor_cpu = match s.limits.preset {
            PowerPreset::Eco => 8.5,
            PowerPreset::Balanced => 15.0,
            PowerPreset::Performance => 24.0,
            PowerPreset::Custom => 14.0,
        };
        let max_cpu_cap = if load_frac > 0.65 {
            s.limits.cpu_pl2_watts as f32
        } else {
            s.limits.cpu_pl1_watts as f32
        };
        let cpu_watts = (idle_floor_cpu
            + load_frac * (max_cpu_cap - idle_floor_cpu).max(4.0) * power_scale
            + phase * 1.6)
            .clamp(7.0, s.limits.cpu_pl2_watts as f32);

        let gpu_max_cap = (s.limits.gpu_tgp_watts + s.limits.gpu_dynamic_boost_watts as u16) as f32;
        let sim_gpu_watts = (match s.limits.preset {
            PowerPreset::Eco => 8.0,
            PowerPreset::Balanced => 14.0,
            PowerPreset::Performance => 22.0,
            PowerPreset::Custom => 14.0,
        } + load_frac * (gpu_max_cap - 14.0).max(8.0) * power_scale
            + phase * 2.4)
            .clamp(4.0, gpu_max_cap);

        let gpu_watts = match inputs.host_gpu_power {
            Some(real_w) if s.sim_load_pct <= 25.0 => real_w.min(gpu_max_cap),
            _ => sim_gpu_watts,
        };

        let mut target_cpu_duty = Self::evaluate_fan_duty(&s.cpu_curve, s.cpu_temp_c);
        let mut target_gpu_duty = Self::evaluate_fan_duty(&s.gpu_curve, s.gpu_temp_c);

        // Performance mode engages proactive baseline cooling airflow cleanly unless custom spline overrides it
        if matches!(s.limits.preset, PowerPreset::Performance) {
            if !s.custom_cpu_curve {
                target_cpu_duty = target_cpu_duty.max(44.0 + load_frac * 26.0).min(100.0);
            }
            if !s.custom_gpu_curve {
                target_gpu_duty = target_gpu_duty.max(46.0 + load_frac * 26.0).min(100.0);
            }
        }

        // Smooth step response respecting hysteresis
        let cpu_alpha = if target_cpu_duty >= s.cpu_fan_duty_pct { 0.45 } else { 0.28 };
        let gpu_alpha = if target_gpu_duty >= s.gpu_fan_duty_pct { 0.45 } else { 0.28 };
        s.cpu_fan_duty_pct = (s.cpu_fan_duty_pct + (target_cpu_duty - s.cpu_fan_duty_pct) * cpu_alpha).clamp(0.0, 100.0);
        s.gpu_fan_duty_pct = (s.gpu_fan_duty_pct + (target_gpu_duty - s.gpu_fan_duty_pct) * gpu_alpha).clamp(0.0, 100.0);

        let target_cpu_temp =
            (37.0 + cpu_watts * 0.62 - s.cpu_fan_duty_pct * 0.14).min(s.limits.thermal_throttle_c as f32);
        let target_gpu_temp = match inputs.host_gpu_temp {
            Some(real_t) if s.sim_load_pct <= 25.0 => real_t,
            _ => (35.0 + gpu_watts * 0.38 - s.gpu_fan_duty_pct * 0.11).min(87.0),
        };

        s.cpu_temp_c += (target_cpu_temp - s.cpu_temp_c) * 0.28;
        s.gpu_temp_c += (target_gpu_temp - s.gpu_temp_c) * 0.28;

        let cpu_rpm = if s.cpu_fan_duty_pct <= 0.5 {
            0
        } else {
            (1500.0 + s.cpu_fan_duty_pct * 40.0).round() as u16
        };
        let gpu_rpm = if s.gpu_fan_duty_pct <= 0.5 {
            0
        } else {
            (1500.0 + s.gpu_fan_duty_pct * 40.0).round() as u16
        };

        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let base_p_clock = (3400.0 + load_frac * 1950.0) as u16;
        let cpu_clocks_mhz = (0..8)
            .map(|i| base_p_clock.saturating_sub((i as u16) * 45) + ((phase * 30.0) as i16).unsigned_abs())
            .collect();

        TelemetrySnapshot {
            timestamp_ms: now_ms,
            cpu_temp_c: (s.cpu_temp_c * 10.0).round() / 10.0,
            gpu_temp_c: (s.gpu_temp_c * 10.0).round() / 10.0,
            cpu_package_w: (cpu_watts * 10.0).round() / 10.0,
            gpu_tgp_w: (gpu_watts * 10.0).round() / 10.0,
            cpu_clocks_mhz,
            gpu_clock_mhz: (1520.0 + load_frac * 1080.0) as u16,
            vram_used_mb: (1840.0 + load_frac * 4850.0) as u32,
            vram_total_mb: 8192,
            ram_used_mb: (9800.0 + load_frac * 8200.0) as u32,
            ram_standby_mb: 4280,
            ram_total_mb: 24576,
            cpu_fan_rpm: cpu_rpm,
            gpu_fan_rpm: gpu_rpm,
            on_battery: s.on_battery,
            battery_pct: s.battery_pct,
            battery_rate_w: if s.on_battery {
                -(cpu_watts + gpu_watts + 12.0)
            } else {
                14.5
            },
            fps: if load_frac > 0.35 {
                148.0 + phase * 11.0
            } else {
                180.0
            },
            frame_time_ms: if load_frac > 0.35 {
                6.75 - phase * 0.45
            } else {
                5.56
            },
            ping_ms: 14.2 + phase.abs() * 2.4,
            jitter_ms: 1.1 + phase.abs() * 0.6,
            packet_loss_pct: 0.0,
            app_ram_mb: 41.8,
            app_cpu_pct: 0.3,
        }
    }

    pub fn evaluate_fan_duty(curve: &FanCurveConfig, temp_c: f32) -> f32 {
        if curve.zero_rpm_enabled && temp_c <= curve.zero_rpm_cutoff_c as f32 {
            return 0.0;
        }
        if curve.points.is_empty() {
            return 45.0;
        }
        if temp_c <= curve.points[0].temp_c as f32 {
            return curve.points[0].duty_pct as f32;
        }
        for pair in curve.points.windows(2) {
            let p0 = &pair[0];
            let p1 = &pair[1];
            if temp_c <= p1.temp_c as f32 {
                let span = (p1.temp_c - p0.temp_c).max(1) as f32;
                let t = (temp_c - p0.temp_c as f32) / span;
                return p0.duty_pct as f32 + (p1.duty_pct as f32 - p0.duty_pct as f32) * t;
            }
        }
        curve.points.last().map(|p| p.duty_pct as f32).unwrap_or(100.0)
    }
}

impl ThermalController for MockThermalController {
    fn poll_telemetry<'a>(&'a self) -> HalFuture<'a, TelemetrySnapshot> {
        Box::pin(async move {
            Ok(self
                .step_with_host(ThermalSnapshotInputs {
                    host_cpu_load: None,
                    host_gpu_temp: None,
                    host_gpu_power: None,
                })
                .await)
        })
    }

    fn get_power_limits<'a>(&'a self) -> HalFuture<'a, PowerLimits> {
        Box::pin(async move { Ok(self.state.read().await.limits.clone()) })
    }

    fn apply_power_limits<'a>(&'a self, limits: PowerLimits) -> HalFuture<'a, PowerLimits> {
        Box::pin(async move {
            if limits.cpu_pl1_watts > limits.cpu_pl2_watts {
                return Err(HalError::InvalidParameter("PL1 cannot exceed PL2".into()));
            }
            let mut s = self.state.write().await;
            s.limits = limits.clone();
            Ok(limits)
        })
    }

    fn get_fan_curve<'a>(&'a self, fan_id: &'a str) -> HalFuture<'a, FanCurveConfig> {
        Box::pin(async move {
            let s = self.state.read().await;
            match fan_id {
                "cpu" => Ok(s.cpu_curve.clone()),
                "gpu" => Ok(s.gpu_curve.clone()),
                _ => Err(HalError::InvalidParameter(format!("Unknown fan_id: {fan_id}"))),
            }
        })
    }

    fn apply_fan_curve<'a>(&'a self, curve: FanCurveConfig) -> HalFuture<'a, FanCurveConfig> {
        Box::pin(async move {
            let mut s = self.state.write().await;
            match curve.fan_id.as_str() {
                "cpu" => {
                    s.cpu_curve = curve.clone();
                    s.custom_cpu_curve = true;
                }
                "gpu" => {
                    s.gpu_curve = curve.clone();
                    s.custom_gpu_curve = true;
                }
                other => return Err(HalError::InvalidParameter(format!("Unknown fan_id: {other}"))),
            }
            Ok(curve)
        })
    }

    fn set_sim_workload<'a>(&'a self, load_pct: f32, on_battery: bool) -> HalFuture<'a, ()> {
        Box::pin(async move {
            let mut s = self.state.write().await;
            s.sim_load_pct = load_pct.clamp(0.0, 100.0);
            s.on_battery = on_battery;
            Ok(())
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zero_rpm_cuts_duty_below_cutoff() {
        let ctrl = MockThermalController::new();
        let rt = tokio::runtime::Runtime::new().unwrap();
        let curve = rt.block_on(ctrl.get_fan_curve("cpu")).unwrap();
        assert_eq!(MockThermalController::evaluate_fan_duty(&curve, 44.0), 0.0);
        assert!(MockThermalController::evaluate_fan_duty(&curve, 70.0) > 48.0);
    }

    #[test]
    fn power_presets_and_load_escalate_wattage_and_fan_rpm() {
        let ctrl = MockThermalController::new();
        let rt = tokio::runtime::Runtime::new().unwrap();

        rt.block_on(async {
            ctrl.apply_power_limits(PowerLimits {
                preset: PowerPreset::Eco,
                cpu_pl1_watts: 25,
                cpu_pl2_watts: 35,
                turbo_tau_sec: 12,
                gpu_tgp_watts: 55,
                gpu_dynamic_boost_watts: 0,
                thermal_throttle_c: 85,
            })
            .await
            .unwrap();
            ctrl.set_sim_workload(15.0, false).await.unwrap();
            let eco_snap = ctrl.poll_telemetry().await.unwrap();

            ctrl.apply_power_limits(PowerLimits {
                preset: PowerPreset::Performance,
                cpu_pl1_watts: 65,
                cpu_pl2_watts: 85,
                turbo_tau_sec: 56,
                gpu_tgp_watts: 100,
                gpu_dynamic_boost_watts: 15,
                thermal_throttle_c: 97,
            })
            .await
            .unwrap();
            ctrl.set_sim_workload(85.0, false).await.unwrap();

            let mut perf_snap = eco_snap.clone();
            for _ in 0..8 {
                perf_snap = ctrl.poll_telemetry().await.unwrap();
            }

            assert!(perf_snap.cpu_package_w > eco_snap.cpu_package_w + 25.0);
            assert!(perf_snap.gpu_tgp_w > eco_snap.gpu_tgp_w + 45.0);
            assert!(perf_snap.cpu_fan_rpm > eco_snap.cpu_fan_rpm + 800);
            assert!(perf_snap.gpu_fan_rpm > eco_snap.gpu_fan_rpm + 800);
        });
    }

    #[test]
    fn custom_fan_curve_drives_fan_rpm_up_to_5500() {
        let ctrl = MockThermalController::new();
        let rt = tokio::runtime::Runtime::new().unwrap();

        rt.block_on(async {
            ctrl.apply_fan_curve(FanCurveConfig {
                fan_id: "cpu".into(),
                points: vec![
                    FanPoint { temp_c: 30, duty_pct: 100 },
                    FanPoint { temp_c: 90, duty_pct: 100 },
                ],
                hysteresis_c: 2,
                spin_up_delay_ms: 0,
                zero_rpm_enabled: false,
                zero_rpm_cutoff_c: 30,
            })
            .await
            .unwrap();

            let mut latest = ctrl.poll_telemetry().await.unwrap();
            for _ in 0..16 {
                latest = ctrl.poll_telemetry().await.unwrap();
            }
            assert!(latest.cpu_fan_rpm >= 5450);
        });
    }
}
