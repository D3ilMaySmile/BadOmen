use crate::events::{GlobalShortcutPayload, EVENT_GLOBAL_SHORTCUT};
use crate::hal::types::*;
use crate::hal::HalRegistry;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

pub type SharedHal = Arc<HalRegistry>;

fn map_err(err: crate::hal::HalError) -> String {
    err.to_string()
}

fn config_file_path() -> PathBuf {
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("BAD_OMEN").join("ui_state_v3.json")
}

#[tauri::command]
pub async fn get_backend_kind(hal: State<'_, SharedHal>) -> Result<HalBackendKind, String> {
    Ok(hal.backend)
}

#[tauri::command]
pub async fn get_system_hardware_info(
    hal: State<'_, SharedHal>,
) -> Result<SystemHardwareInfo, String> {
    Ok(hal.hardware_info.clone())
}

#[tauri::command]
pub async fn load_persisted_state() -> Result<Option<String>, String> {
    let path = config_file_path();
    if !path.exists() {
        return Ok(None);
    }
    std::fs::read_to_string(&path)
        .map(Some)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn save_persisted_state(json_payload: String) -> Result<(), String> {
    let path = config_file_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&path, json_payload).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn detect_keyboard_backend(
    hal: State<'_, SharedHal>,
) -> Result<KeyboardBackendStatus, String> {
    hal.keyboard_rgb.detect_hardware().await.map_err(map_err)
}

#[tauri::command]
pub async fn get_keyboard_backend_status(
    hal: State<'_, SharedHal>,
) -> Result<KeyboardBackendStatus, String> {
    hal.keyboard_rgb.backend_status().await.map_err(map_err)
}

#[tauri::command]
pub async fn test_keyboard_sync(
    hal: State<'_, SharedHal>,
) -> Result<KeyboardSyncTestResult, String> {
    hal.keyboard_rgb.test_sync().await.map_err(map_err)
}

#[tauri::command]
pub async fn push_lighting_frame(
    hal: State<'_, SharedHal>,
    frame: LightingFrame,
) -> Result<LightingDriverStatus, String> {
    let kb_status = hal.keyboard_rgb.send_colors(frame.clone()).await.map_err(map_err)?;
    let mut status = hal.lighting.push_frame(frame).await.map_err(map_err)?;
    status.keyboard_backend = kb_status;
    Ok(status)
}

#[tauri::command]
pub async fn set_lighting_battery_rule(
    hal: State<'_, SharedHal>,
    dim_pct: u8,
    disable_on_battery: bool,
) -> Result<(), String> {
    hal.lighting
        .set_battery_dim_rule(dim_pct, disable_on_battery)
        .await
        .map_err(map_err)
}

#[tauri::command]
pub async fn get_lighting_status(hal: State<'_, SharedHal>) -> Result<LightingDriverStatus, String> {
    let mut status = hal.lighting.status().await.map_err(map_err)?;
    status.keyboard_backend = hal.keyboard_rgb.backend_status().await.map_err(map_err)?;
    Ok(status)
}

pub fn apply_global_shortcuts_on_app(
    app: &AppHandle,
    bindings: Vec<GlobalShortcutBinding>,
) -> Vec<GlobalShortcutBinding> {
    let _ = app.global_shortcut().unregister_all();
    let mut out = Vec::with_capacity(bindings.len());

    for mut b in bindings {
        let id = b.id.clone();
        let accel = b.accelerator.clone();
        let accel_for_cb = accel.clone();
        let res = app.global_shortcut().on_shortcut(
            accel.as_str(),
            move |app_handle, _shortcut, event| {
                if event.state == ShortcutState::Pressed {
                    let _ = app_handle.emit(
                        EVENT_GLOBAL_SHORTCUT,
                        GlobalShortcutPayload {
                            id: id.clone(),
                            accelerator: accel_for_cb.clone(),
                        },
                    );
                }
            },
        );
        b.registered = res.is_ok();
        out.push(b);
    }
    out
}

#[tauri::command]
pub async fn register_global_shortcuts(
    app: AppHandle,
    bindings: Vec<GlobalShortcutBinding>,
) -> Result<Vec<GlobalShortcutBinding>, String> {
    Ok(apply_global_shortcuts_on_app(&app, bindings))
}

#[tauri::command]
pub async fn poll_telemetry(hal: State<'_, SharedHal>) -> Result<TelemetrySnapshot, String> {
    hal.thermal.poll_telemetry().await.map_err(map_err)
}

#[tauri::command]
pub async fn get_power_limits(hal: State<'_, SharedHal>) -> Result<PowerLimits, String> {
    hal.thermal.get_power_limits().await.map_err(map_err)
}

#[tauri::command]
pub async fn apply_power_limits(
    hal: State<'_, SharedHal>,
    limits: PowerLimits,
) -> Result<PowerLimits, String> {
    hal.thermal.apply_power_limits(limits).await.map_err(map_err)
}

#[tauri::command]
pub async fn get_fan_curve(
    hal: State<'_, SharedHal>,
    fan_id: String,
) -> Result<FanCurveConfig, String> {
    hal.thermal.get_fan_curve(&fan_id).await.map_err(map_err)
}

#[tauri::command]
pub async fn apply_fan_curve(
    hal: State<'_, SharedHal>,
    curve: FanCurveConfig,
) -> Result<FanCurveConfig, String> {
    hal.thermal.apply_fan_curve(curve).await.map_err(map_err)
}

#[tauri::command]
pub async fn set_sim_workload(
    hal: State<'_, SharedHal>,
    load_pct: f32,
    on_battery: bool,
) -> Result<DisplayConfig, String> {
    hal.thermal
        .set_sim_workload(load_pct, on_battery)
        .await
        .map_err(map_err)?;
    hal.mux.notify_power_source(on_battery).await.map_err(map_err)
}

#[tauri::command]
pub async fn get_undervolt(hal: State<'_, SharedHal>) -> Result<UndervoltConfig, String> {
    hal.tuner.get_undervolt().await.map_err(map_err)
}

#[tauri::command]
pub async fn apply_undervolt(
    hal: State<'_, SharedHal>,
    config: UndervoltConfig,
) -> Result<UndervoltConfig, String> {
    hal.tuner.apply_undervolt(config).await.map_err(map_err)
}

#[tauri::command]
pub async fn get_gpu_tuning(hal: State<'_, SharedHal>) -> Result<GpuTuningConfig, String> {
    hal.tuner.get_gpu_tuning().await.map_err(map_err)
}

#[tauri::command]
pub async fn apply_gpu_tuning(
    hal: State<'_, SharedHal>,
    config: GpuTuningConfig,
) -> Result<GpuTuningConfig, String> {
    hal.tuner.apply_gpu_tuning(config).await.map_err(map_err)
}

#[tauri::command]
pub async fn get_watchdog_state(hal: State<'_, SharedHal>) -> Result<WatchdogState, String> {
    hal.tuner.get_watchdog().await.map_err(map_err)
}

#[tauri::command]
pub async fn set_watchdog_armed(
    hal: State<'_, SharedHal>,
    armed: bool,
) -> Result<WatchdogState, String> {
    hal.tuner.set_watchdog_armed(armed).await.map_err(map_err)
}

#[tauri::command]
pub async fn run_transient_validation(
    hal: State<'_, SharedHal>,
    duration_sec: u16,
) -> Result<StressTestResult, String> {
    hal.tuner
        .run_transient_validation(duration_sec)
        .await
        .map_err(map_err)
}

#[tauri::command]
pub async fn trigger_watchdog_recovery(
    hal: State<'_, SharedHal>,
    reason: String,
) -> Result<WatchdogState, String> {
    hal.tuner
        .trigger_watchdog_recovery(reason)
        .await
        .map_err(map_err)
}

#[tauri::command]
pub async fn get_display_config(hal: State<'_, SharedHal>) -> Result<DisplayConfig, String> {
    hal.mux.get_display_config().await.map_err(map_err)
}

#[tauri::command]
pub async fn set_mux_mode(
    hal: State<'_, SharedHal>,
    mode: MuxMode,
) -> Result<DisplayConfig, String> {
    hal.mux.set_mux_mode(mode).await.map_err(map_err)
}

#[tauri::command]
pub async fn apply_panel_controls(
    hal: State<'_, SharedHal>,
    ac_refresh_hz: u16,
    battery_refresh_hz: u16,
    auto_switch_battery_hz: bool,
    overdrive: OverdriveLevel,
    color_gamut: ColorGamut,
) -> Result<DisplayConfig, String> {
    hal.mux
        .apply_panel_controls(
            ac_refresh_hz,
            battery_refresh_hz,
            auto_switch_battery_hz,
            overdrive,
            color_gamut,
        )
        .await
        .map_err(map_err)
}

#[tauri::command]
pub async fn get_network_rules(
    hal: State<'_, SharedHal>,
) -> Result<(NicSplitConfig, Vec<QosProcessRule>), String> {
    hal.network.get_rules().await.map_err(map_err)
}

#[tauri::command]
pub async fn set_network_split(
    hal: State<'_, SharedHal>,
    config: NicSplitConfig,
) -> Result<NicSplitConfig, String> {
    hal.network.set_split_config(config).await.map_err(map_err)
}

#[tauri::command]
pub async fn upsert_qos_rule(
    hal: State<'_, SharedHal>,
    rule: QosProcessRule,
) -> Result<Vec<QosProcessRule>, String> {
    hal.network.upsert_rule(rule).await.map_err(map_err)
}

#[tauri::command]
pub async fn simulate_foreground_exe(
    hal: State<'_, SharedHal>,
    exe_name: Option<String>,
) -> Result<Option<ForegroundProcessEvent>, String> {
    hal.watcher
        .simulate_foreground(exe_name)
        .await
        .map_err(map_err)
}

#[tauri::command]
pub async fn get_boost_state(hal: State<'_, SharedHal>) -> Result<BoostState, String> {
    hal.watcher.get_boost_state().await.map_err(map_err)
}

#[tauri::command]
pub async fn engage_boost(
    hal: State<'_, SharedHal>,
    enabled: bool,
) -> Result<BoostState, String> {
    hal.watcher.engage_boost(enabled).await.map_err(map_err)
}

#[tauri::command]
pub async fn set_high_res_timer(
    hal: State<'_, SharedHal>,
    enabled: bool,
) -> Result<BoostState, String> {
    hal.watcher.set_high_res_timer(enabled).await.map_err(map_err)
}

#[tauri::command]
pub async fn purge_standby_ram(hal: State<'_, SharedHal>) -> Result<BoostState, String> {
    hal.watcher.purge_standby_ram().await.map_err(map_err)
}

#[tauri::command]
pub async fn clean_shader_cache(hal: State<'_, SharedHal>) -> Result<BoostState, String> {
    hal.watcher.clean_shader_cache().await.map_err(map_err)
}
