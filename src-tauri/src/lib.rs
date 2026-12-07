mod commands;
mod events;
pub mod hal;

use commands::apply_global_shortcuts_on_app;
use events::{
    ForegroundChangedPayload, TelemetryEventPayload, TrayQuickActionPayload,
    EVENT_FOREGROUND_CHANGED, EVENT_TELEMETRY_TICK, EVENT_TRAY_QUICK_ACTION,
};
use hal::types::GlobalShortcutBinding;
use hal::HalRegistry;
use std::sync::Arc;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager};

fn default_global_shortcuts() -> Vec<GlobalShortcutBinding> {
    vec![
        GlobalShortcutBinding {
            id: "power_eco".into(),
            label: "Power Mode: Eco".into(),
            accelerator: "Ctrl+Alt+1".into(),
            registered: false,
        },
        GlobalShortcutBinding {
            id: "power_balanced".into(),
            label: "Power Mode: Balanced".into(),
            accelerator: "Ctrl+Alt+2".into(),
            registered: false,
        },
        GlobalShortcutBinding {
            id: "power_performance".into(),
            label: "Power Mode: Performance".into(),
            accelerator: "Ctrl+Alt+3".into(),
            registered: false,
        },
        GlobalShortcutBinding {
            id: "lighting_cycle".into(),
            label: "Cycle Lighting Preset".into(),
            accelerator: "Ctrl+Alt+L".into(),
            registered: false,
        },
        GlobalShortcutBinding {
            id: "brightness_up".into(),
            label: "Brightness +20%".into(),
            accelerator: "Ctrl+Alt+Up".into(),
            registered: false,
        },
        GlobalShortcutBinding {
            id: "brightness_down".into(),
            label: "Brightness -20%".into(),
            accelerator: "Ctrl+Alt+Down".into(),
            registered: false,
        },
        GlobalShortcutBinding {
            id: "boost_toggle".into(),
            label: "Trigger 1-Click Game Boost".into(),
            accelerator: "Ctrl+Alt+B".into(),
            registered: false,
        },
        GlobalShortcutBinding {
            id: "osd_toggle".into(),
            label: "Toggle In-Game OSD".into(),
            accelerator: "Ctrl+Alt+O".into(),
            registered: false,
        },
    ]
}

fn setup_system_tray(app: &tauri::App) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "Open BAD OMEN", true, None::<&str>)?;
    let hide_item = MenuItem::with_id(app, "hide", "Minimize to Tray", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let eco_item = MenuItem::with_id(app, "power:eco", "Mode: Eco", true, None::<&str>)?;
    let bal_item = MenuItem::with_id(app, "power:balanced", "Mode: Balanced", true, None::<&str>)?;
    let perf_item = MenuItem::with_id(app, "power:performance", "Mode: Performance", true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let rgb_cycle = MenuItem::with_id(app, "rgb:cycle", "Next Lighting Preset", true, None::<&str>)?;
    let rgb_toggle = MenuItem::with_id(app, "rgb:toggle", "Toggle Keyboard RGB", true, None::<&str>)?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit BAD OMEN", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &show_item, &hide_item, &sep1, &eco_item, &bal_item, &perf_item, &sep2, &rgb_cycle,
            &rgb_toggle, &sep3, &quit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("bad-omen-tray")
        .menu(&menu)
        .tooltip("BAD OMEN — Quick Switcher")
        .on_menu_event(|app, event| {
            let id = event.id.as_ref();
            match id {
                "show" => {
                    if let Some(win) = app.get_webview_window("main") {
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                }
                "hide" => {
                    if let Some(win) = app.get_webview_window("main") {
                        let _ = win.hide();
                    }
                }
                "quit" => app.exit(0),
                other => {
                    let mut parts = other.splitn(2, ':');
                    if let (Some(action), Some(value)) = (parts.next(), parts.next()) {
                        let _ = app.emit(
                            EVENT_TRAY_QUICK_ACTION,
                            TrayQuickActionPayload {
                                action: action.to_string(),
                                value: value.to_string(),
                            },
                        );
                    }
                }
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let handle = tray.app_handle();
                if let Some(win) = handle.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
                let _ = handle.emit(
                    EVENT_TRAY_QUICK_ACTION,
                    TrayQuickActionPayload {
                        action: "tray".into(),
                        value: "open_popover".into(),
                    },
                );
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;

    Ok(())
}

fn spawn_background_loops(app: tauri::AppHandle, hal: Arc<HalRegistry>) {
    tauri::async_runtime::spawn(async move {
        let mut last_exe: Option<String> = None;
        let mut interval = tokio::time::interval(Duration::from_millis(650));
        loop {
            interval.tick().await;

            if let Ok(snapshot) = hal.thermal.poll_telemetry().await {
                let _ = app.emit(
                    EVENT_TELEMETRY_TICK,
                    TelemetryEventPayload {
                        backend: hal.backend,
                        snapshot,
                    },
                );
            }

            if let Ok(proc_event) = hal.watcher.current_foreground().await {
                let next_exe = proc_event.as_ref().map(|p| p.exe_name.clone());
                if next_exe != last_exe {
                    last_exe = next_exe;
                    let _ = app.emit(
                        EVENT_FOREGROUND_CHANGED,
                        ForegroundChangedPayload { process: proc_event },
                    );
                }
            }
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let prefer_mock = std::env::var("BAD_OMEN_BACKEND")
        .map(|v| v.eq_ignore_ascii_case("mock"))
        .unwrap_or(false);
    let hal = Arc::new(HalRegistry::new(prefer_mock));

    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(hal.clone())
        .setup(move |app| {
            setup_system_tray(app)?;
            let _ = apply_global_shortcuts_on_app(app.handle(), default_global_shortcuts());
            spawn_background_loops(app.handle().clone(), hal.clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_backend_kind,
            commands::get_system_hardware_info,
            commands::load_persisted_state,
            commands::save_persisted_state,
            commands::detect_keyboard_backend,
            commands::get_keyboard_backend_status,
            commands::test_keyboard_sync,
            commands::push_lighting_frame,
            commands::set_lighting_battery_rule,
            commands::get_lighting_status,
            commands::register_global_shortcuts,
            commands::poll_telemetry,
            commands::get_power_limits,
            commands::apply_power_limits,
            commands::get_fan_curve,
            commands::apply_fan_curve,
            commands::set_sim_workload,
            commands::get_undervolt,
            commands::apply_undervolt,
            commands::get_gpu_tuning,
            commands::apply_gpu_tuning,
            commands::get_watchdog_state,
            commands::set_watchdog_armed,
            commands::run_transient_validation,
            commands::trigger_watchdog_recovery,
            commands::get_display_config,
            commands::set_mux_mode,
            commands::apply_panel_controls,
            commands::get_network_rules,
            commands::set_network_split,
            commands::upsert_qos_rule,
            commands::simulate_foreground_exe,
            commands::get_boost_state,
            commands::engage_boost,
            commands::set_high_res_timer,
            commands::purge_standby_ram,
            commands::clean_shader_cache,
        ])
        .run(tauri::generate_context!())
        .expect("error while running BAD OMEN application");
}
