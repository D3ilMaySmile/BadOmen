use crate::hal::types::{
    BoostServiceEntry, BoostState, ForegroundProcessEvent, ServiceSuspendState,
};
use crate::hal::{HalFuture, ProcessWatcher};
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::RwLock;

struct WatcherState {
    foreground: Option<ForegroundProcessEvent>,
    boost: BoostState,
}

pub struct MockProcessWatcher {
    state: RwLock<WatcherState>,
}

impl MockProcessWatcher {
    pub fn new() -> Self {
        Self {
            state: RwLock::new(WatcherState {
                foreground: None,
                boost: BoostState {
                    boost_active: false,
                    high_res_timer_active: false,
                    timer_resolution_ms: 15.625,
                    reclaimed_ram_mb: 0,
                    shader_cache_mb: 2840,
                    services: vec![
                        BoostServiceEntry {
                            service_name: "wuauserv".into(),
                            display_name: "Windows Update".into(),
                            category: "OS Updater".into(),
                            ram_mb: 245,
                            enabled_for_boost: true,
                            state: ServiceSuspendState::Running,
                        },
                        BoostServiceEntry {
                            service_name: "WSearch".into(),
                            display_name: "Windows Search Indexer".into(),
                            category: "Disk I/O".into(),
                            ram_mb: 310,
                            enabled_for_boost: true,
                            state: ServiceSuspendState::Running,
                        },
                        BoostServiceEntry {
                            service_name: "DiagTrack".into(),
                            display_name: "Connected User Experiences & Telemetry".into(),
                            category: "Telemetry".into(),
                            ram_mb: 118,
                            enabled_for_boost: true,
                            state: ServiceSuspendState::Running,
                        },
                        BoostServiceEntry {
                            service_name: "GameBarPresenceWriter".into(),
                            display_name: "Xbox Game Bar Presence Overlay".into(),
                            category: "Overlay".into(),
                            ram_mb: 94,
                            enabled_for_boost: true,
                            state: ServiceSuspendState::Running,
                        },
                    ],
                },
            }),
        }
    }
}

impl ProcessWatcher for MockProcessWatcher {
    fn current_foreground<'a>(&'a self) -> HalFuture<'a, Option<ForegroundProcessEvent>> {
        Box::pin(async move { Ok(self.state.read().await.foreground.clone()) })
    }

    fn simulate_foreground<'a>(&'a self, exe_name: Option<String>) -> HalFuture<'a, Option<ForegroundProcessEvent>> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            guard.foreground = exe_name.map(|exe| {
                let ts = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);
                ForegroundProcessEvent {
                    pid: 18420,
                    window_title: exe.trim_end_matches(".exe").to_string(),
                    matched_profile_id: Some(exe.to_lowercase()),
                    exe_name: exe,
                    timestamp_ms: ts,
                }
            });
            Ok(guard.foreground.clone())
        })
    }

    fn get_boost_state<'a>(&'a self) -> HalFuture<'a, BoostState> {
        Box::pin(async move { Ok(self.state.read().await.boost.clone()) })
    }

    fn engage_boost<'a>(&'a self, enabled: bool) -> HalFuture<'a, BoostState> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            guard.boost.boost_active = enabled;
            let mut reclaimed = 0u32;
            for svc in &mut guard.boost.services {
                if enabled && svc.enabled_for_boost {
                    svc.state = ServiceSuspendState::Suspended;
                    reclaimed += svc.ram_mb as u32;
                } else {
                    svc.state = ServiceSuspendState::Running;
                }
            }
            guard.boost.reclaimed_ram_mb = reclaimed;
            Ok(guard.boost.clone())
        })
    }

    fn set_high_res_timer<'a>(&'a self, enabled: bool) -> HalFuture<'a, BoostState> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            guard.boost.high_res_timer_active = enabled;
            guard.boost.timer_resolution_ms = if enabled { 0.5 } else { 15.625 };
            Ok(guard.boost.clone())
        })
    }

    fn purge_standby_ram<'a>(&'a self) -> HalFuture<'a, BoostState> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            guard.boost.reclaimed_ram_mb += 3640;
            Ok(guard.boost.clone())
        })
    }

    fn clean_shader_cache<'a>(&'a self) -> HalFuture<'a, BoostState> {
        Box::pin(async move {
            let mut guard = self.state.write().await;
            guard.boost.shader_cache_mb = 0;
            Ok(guard.boost.clone())
        })
    }
}
