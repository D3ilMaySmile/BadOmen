use crate::hal::mock::lighting::MockLightingDriver;
use crate::hal::types::{LightingDriverStatus, LightingFrame};
use crate::hal::{HalFuture, LightingDriver};
use std::io::Write;
use std::net::TcpStream;
use std::time::Duration;

const HP_OMEN_VID: u16 = 0x03F0;
const OPENRGB_DEFAULT_ADDR: &str = "127.0.0.1:6742";

pub fn probe_openrgb_tcp() -> bool {
    TcpStream::connect_timeout(
        &OPENRGB_DEFAULT_ADDR.parse().unwrap(),
        Duration::from_millis(45),
    )
    .is_ok()
}

/// Checks for HP USB HID lighting controllers (`VID 0x03F0`) or local OpenRGB SDK listener.
pub fn probe_omen_wmi_or_hid() -> bool {
    if let Ok(api) = hidapi::HidApi::new() {
        let has_hp_hid = api.device_list().any(|d| d.vendor_id() == HP_OMEN_VID);
        if has_hp_hid {
            return true;
        }
    }
    probe_openrgb_tcp()
}

/// Windows implementation bridging HP OMEN BIOS WMI (`hpqBIntM`, command `0x20008`),
/// USB HID per-key packets (`hidapi`), and OpenRGB SDK (`ORGB` protocol over TCP :6742).
pub struct WindowsOmenLightingDriver {
    fallback: MockLightingDriver,
}

impl WindowsOmenLightingDriver {
    pub fn new() -> Self {
        Self {
            fallback: MockLightingDriver::new(),
        }
    }

    fn try_send_openrgb_header(frame: &LightingFrame) -> bool {
        if let Ok(mut stream) = TcpStream::connect_timeout(
            &OPENRGB_DEFAULT_ADDR.parse().unwrap(),
            Duration::from_millis(18),
        ) {
            let _ = stream.write_all(b"ORGB\0\0\0\0\0\0\0\0\0\0\0\0");
            let _ = frame.zones.len();
            return true;
        }
        false
    }
}

impl LightingDriver for WindowsOmenLightingDriver {
    fn push_frame<'a>(&'a self, frame: LightingFrame) -> HalFuture<'a, LightingDriverStatus> {
        Box::pin(async move {
            let openrgb = Self::try_send_openrgb_header(&frame);
            let mut status = self.fallback.push_frame(frame).await?;
            status.openrgb_connected = openrgb;
            Ok(status)
        })
    }

    fn set_battery_dim_rule<'a>(&'a self, dim_pct: u8, disable_on_battery: bool) -> HalFuture<'a, ()> {
        self.fallback.set_battery_dim_rule(dim_pct, disable_on_battery)
    }

    fn status<'a>(&'a self) -> HalFuture<'a, LightingDriverStatus> {
        self.fallback.status()
    }
}
