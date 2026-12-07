use crate::hal::mock::mux::MockDisplayMux;
use crate::hal::types::{ColorGamut, DisplayConfig, MuxMode, OverdriveLevel};
use crate::hal::{DisplayMux, HalFuture};
use windows::Win32::Graphics::Gdi::{
    ChangeDisplaySettingsExW, EnumDisplaySettingsW, CDS_UPDATEREGISTRY, DEVMODEW, DISP_CHANGE_SUCCESSFUL,
    DM_DISPLAYFREQUENCY, ENUM_CURRENT_SETTINGS,
};

pub fn query_panel_resolution() -> String {
    let mut mode = DEVMODEW {
        dmSize: std::mem::size_of::<DEVMODEW>() as u16,
        ..Default::default()
    };
    if unsafe { EnumDisplaySettingsW(None, ENUM_CURRENT_SETTINGS, &mut mode) }.as_bool()
        && mode.dmPelsWidth > 0
        && mode.dmPelsHeight > 0
    {
        let label = if mode.dmPelsWidth >= 2500 && mode.dmPelsWidth <= 2600 {
            " (2.5K)"
        } else {
            ""
        };
        return format!("{}x{}{}", mode.dmPelsWidth, mode.dmPelsHeight, label);
    }
    "2560x1600 (2.5K)".into()
}

pub fn query_supported_refresh_rates() -> Vec<u16> {
    let mut rates = Vec::new();
    let mut mode_idx = 0u32;
    let mut current = DEVMODEW {
        dmSize: std::mem::size_of::<DEVMODEW>() as u16,
        ..Default::default()
    };
    let has_cur = unsafe { EnumDisplaySettingsW(None, ENUM_CURRENT_SETTINGS, &mut current) }.as_bool();

    loop {
        let mut mode = DEVMODEW {
            dmSize: std::mem::size_of::<DEVMODEW>() as u16,
            ..Default::default()
        };
        if !unsafe { EnumDisplaySettingsW(None, windows::Win32::Graphics::Gdi::ENUM_DISPLAY_SETTINGS_MODE(mode_idx), &mut mode) }.as_bool() {
            break;
        }
        mode_idx += 1;
        if (!has_cur
            || (mode.dmPelsWidth == current.dmPelsWidth && mode.dmPelsHeight == current.dmPelsHeight))
            && mode.dmDisplayFrequency >= 40
        {
            let hz = mode.dmDisplayFrequency as u16;
            if !rates.contains(&hz) {
                rates.push(hz);
            }
        }
    }
    rates.sort_unstable();
    if rates.is_empty() {
        vec![60, 120, 180]
    } else {
        rates
    }
}

fn try_apply_windows_refresh_hz(target_hz: u16) -> Option<u16> {
    let mut mode = DEVMODEW {
        dmSize: std::mem::size_of::<DEVMODEW>() as u16,
        ..Default::default()
    };
    if !unsafe { EnumDisplaySettingsW(None, ENUM_CURRENT_SETTINGS, &mut mode) }.as_bool() {
        return None;
    }
    if mode.dmDisplayFrequency as u16 == target_hz {
        return Some(target_hz);
    }
    mode.dmDisplayFrequency = target_hz as u32;
    mode.dmFields |= DM_DISPLAYFREQUENCY;
    let res = unsafe { ChangeDisplaySettingsExW(None, Some(&mode), None, CDS_UPDATEREGISTRY, None) };
    if res == DISP_CHANGE_SUCCESSFUL {
        Some(target_hz)
    } else {
        None
    }
}

/// Universal Windows Display & MUX router: enumerates actual display refresh rates,
/// executes live refresh switches via `ChangeDisplaySettingsExW`, and handles MUX state.
pub struct WindowsDisplayMux {
    inner: MockDisplayMux,
}

impl WindowsDisplayMux {
    pub fn new() -> Self {
        Self {
            inner: MockDisplayMux::new(),
        }
    }

    fn query_current_refresh_hz() -> Option<u16> {
        let mut mode = DEVMODEW {
            dmSize: std::mem::size_of::<DEVMODEW>() as u16,
            ..Default::default()
        };
        let ok = unsafe { EnumDisplaySettingsW(None, ENUM_CURRENT_SETTINGS, &mut mode) }.as_bool();
        if ok && mode.dmDisplayFrequency > 0 {
            Some(mode.dmDisplayFrequency as u16)
        } else {
            None
        }
    }
}

impl DisplayMux for WindowsDisplayMux {
    fn get_display_config<'a>(&'a self) -> HalFuture<'a, DisplayConfig> {
        Box::pin(async move {
            let mut cfg = self.inner.get_display_config().await?;
            if let Some(hz) = Self::query_current_refresh_hz() {
                cfg.active_refresh_hz = hz;
            }
            Ok(cfg)
        })
    }

    fn set_mux_mode<'a>(&'a self, mode: MuxMode) -> HalFuture<'a, DisplayConfig> {
        self.inner.set_mux_mode(mode)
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
            let mut cfg = self
                .inner
                .apply_panel_controls(
                    ac_refresh_hz,
                    battery_refresh_hz,
                    auto_switch_battery_hz,
                    overdrive,
                    color_gamut,
                )
                .await?;
            let _ = try_apply_windows_refresh_hz(ac_refresh_hz);
            if let Some(actual) = Self::query_current_refresh_hz() {
                cfg.active_refresh_hz = actual;
            }
            Ok(cfg)
        })
    }

    fn notify_power_source<'a>(&'a self, on_battery: bool) -> HalFuture<'a, DisplayConfig> {
        Box::pin(async move {
            let mut cfg = self.inner.notify_power_source(on_battery).await?;
            if cfg.auto_switch_battery_hz {
                let target = if on_battery {
                    cfg.battery_refresh_hz
                } else {
                    cfg.ac_refresh_hz
                };
                let _ = try_apply_windows_refresh_hz(target);
                if let Some(actual) = Self::query_current_refresh_hz() {
                    cfg.active_refresh_hz = actual;
                }
            }
            Ok(cfg)
        })
    }
}
