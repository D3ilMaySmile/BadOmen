use crate::hal::types::{ColorGamut, DisplayConfig, MuxMode, OverdriveLevel};
use crate::hal::{DisplayMux, HalFuture};
use tokio::sync::RwLock;

pub struct MockDisplayMux {
    config: RwLock<DisplayConfig>,
}

impl MockDisplayMux {
    pub fn new() -> Self {
        Self {
            config: RwLock::new(DisplayConfig {
                mux_mode: MuxMode::AdvancedOptimus,
                ac_refresh_hz: 180,
                battery_refresh_hz: 60,
                active_refresh_hz: 180,
                auto_switch_battery_hz: true,
                overdrive: OverdriveLevel::Normal,
                color_gamut: ColorGamut::DciP3,
                dgpu_power_rail_active: true,
                pending_reboot: false,
            }),
        }
    }
}

impl DisplayMux for MockDisplayMux {
    fn get_display_config<'a>(&'a self) -> HalFuture<'a, DisplayConfig> {
        Box::pin(async move { Ok(self.config.read().await.clone()) })
    }

    fn set_mux_mode<'a>(&'a self, mode: MuxMode) -> HalFuture<'a, DisplayConfig> {
        Box::pin(async move {
            let mut cfg = self.config.write().await;
            cfg.pending_reboot = matches!(mode, MuxMode::DiscreteOnly) && matches!(cfg.mux_mode, MuxMode::MsHybrid);
            cfg.mux_mode = mode;
            cfg.dgpu_power_rail_active = !matches!(mode, MuxMode::IgpuEco);
            Ok(cfg.clone())
        })
    }

    fn apply_panel_controls<'a>(
        &'a self,
        ac_refresh_hz: u16,
        battery_refresh_hz: u16,
        auto_switch_battery_hz: bool,
        overdrive: OverdriveLevel,
        color_gamut: ColorGamut,
    ) -> HalFuture<'a, DisplayConfig> {
        Box::pin(async move {
            let mut cfg = self.config.write().await;
            cfg.ac_refresh_hz = ac_refresh_hz;
            cfg.battery_refresh_hz = battery_refresh_hz;
            cfg.auto_switch_battery_hz = auto_switch_battery_hz;
            cfg.overdrive = overdrive;
            cfg.color_gamut = color_gamut;
            cfg.active_refresh_hz = ac_refresh_hz;
            Ok(cfg.clone())
        })
    }

    fn notify_power_source<'a>(&'a self, on_battery: bool) -> HalFuture<'a, DisplayConfig> {
        Box::pin(async move {
            let mut cfg = self.config.write().await;
            if cfg.auto_switch_battery_hz {
                cfg.active_refresh_hz = if on_battery { cfg.battery_refresh_hz } else { cfg.ac_refresh_hz };
            }
            if on_battery && matches!(cfg.mux_mode, MuxMode::IgpuEco) {
                cfg.dgpu_power_rail_active = false;
            } else if !on_battery && !matches!(cfg.mux_mode, MuxMode::IgpuEco) {
                cfg.dgpu_power_rail_active = true;
            }
            Ok(cfg.clone())
        })
    }
}
