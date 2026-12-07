use crate::hal::types::{ForegroundProcessEvent, HalBackendKind, TelemetrySnapshot};
use serde::Serialize;

pub const EVENT_TELEMETRY_TICK: &str = "bad-omen://telemetry-tick";
pub const EVENT_FOREGROUND_CHANGED: &str = "bad-omen://foreground-changed";
pub const EVENT_TRAY_QUICK_ACTION: &str = "bad-omen://tray-quick-action";
pub const EVENT_GLOBAL_SHORTCUT: &str = "bad-omen://global-shortcut";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryEventPayload {
    pub backend: HalBackendKind,
    pub snapshot: TelemetrySnapshot,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForegroundChangedPayload {
    pub process: Option<ForegroundProcessEvent>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayQuickActionPayload {
    pub action: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalShortcutPayload {
    pub id: String,
    pub accelerator: String,
}
