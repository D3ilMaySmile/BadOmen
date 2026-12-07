use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum HalBackendKind {
    Mock,
    WindowsNative,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardwareCapabilities {
    pub omen_hid_or_wmi: bool,
    pub openrgb_sdk: bool,
    pub nvidia_smi: bool,
    pub win32_battery: bool,
    pub win32_display_hz: bool,
    pub win32_process_watcher: bool,
    pub win32_high_res_timer: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemHardwareInfo {
    pub backend: HalBackendKind,
    pub manufacturer: String,
    pub model: String,
    pub cpu_name: String,
    pub gpu_name: String,
    pub core_count: usize,
    pub ram_total_mb: u32,
    pub panel_resolution: String,
    pub supported_refresh_rates: Vec<u16>,
    pub capabilities: HardwareCapabilities,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct RgbColor {
    pub r: u8,
    pub g: u8,
    pub b: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LightingZoneOutput {
    pub zone_id: String,
    pub color: RgbColor,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LightingFrame {
    pub frame_id: u64,
    pub target_fps: u8,
    pub brightness_scale: f32,
    pub zones: Vec<LightingZoneOutput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LightingDeviceInfo {
    pub id: String,
    pub name: String,
    pub protocol: String,
    pub led_count: usize,
    pub connected: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum KeyboardBackendKind {
    WindowsLampArray,
    HpOmenWmiHid,
    OpenRgbSdk,
    QmkViaHid,
    PreviewFallback,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyboardBackendStatus {
    pub active_backend: KeyboardBackendKind,
    pub connected: bool,
    pub device_name: String,
    pub status_label: String,
    pub hint: String,
    pub led_count: usize,
    pub packets_per_sec: u32,
    pub probed_backends: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyboardSyncTestResult {
    pub ok: bool,
    pub backend: KeyboardBackendKind,
    pub device_name: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalShortcutBinding {
    pub id: String,
    pub label: String,
    pub accelerator: String,
    pub registered: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LightingDriverStatus {
    pub active_fps: u8,
    pub packets_per_sec: u32,
    pub bytes_per_sec: u32,
    pub battery_dim_applied: bool,
    pub openrgb_connected: bool,
    pub keyboard_backend: KeyboardBackendStatus,
    pub devices: Vec<LightingDeviceInfo>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PowerPreset {
    Eco,
    Balanced,
    Performance,
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PowerLimits {
    pub preset: PowerPreset,
    pub cpu_pl1_watts: u16,
    pub cpu_pl2_watts: u16,
    pub turbo_tau_sec: u8,
    pub gpu_tgp_watts: u16,
    pub gpu_dynamic_boost_watts: u8,
    pub thermal_throttle_c: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FanPoint {
    pub temp_c: u8,
    pub duty_pct: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FanCurveConfig {
    pub fan_id: String,
    pub points: Vec<FanPoint>,
    pub hysteresis_c: u8,
    pub spin_up_delay_ms: u16,
    pub zero_rpm_enabled: bool,
    pub zero_rpm_cutoff_c: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetrySnapshot {
    pub timestamp_ms: u64,
    pub cpu_temp_c: f32,
    pub gpu_temp_c: f32,
    pub cpu_package_w: f32,
    pub gpu_tgp_w: f32,
    pub cpu_clocks_mhz: Vec<u16>,
    pub gpu_clock_mhz: u16,
    pub vram_used_mb: u32,
    pub vram_total_mb: u32,
    pub ram_used_mb: u32,
    pub ram_standby_mb: u32,
    pub ram_total_mb: u32,
    pub cpu_fan_rpm: u16,
    pub gpu_fan_rpm: u16,
    pub on_battery: bool,
    pub battery_pct: u8,
    pub battery_rate_w: f32,
    pub fps: f32,
    pub frame_time_ms: f32,
    pub ping_ms: f32,
    pub jitter_ms: f32,
    pub packet_loss_pct: f32,
    pub app_ram_mb: f32,
    pub app_cpu_pct: f32,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CpuVendorMode {
    IntelFivrMsr,
    AmdCurveOptimizer,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UndervoltConfig {
    pub vendor_mode: CpuVendorMode,
    pub sync_all_cores: bool,
    pub global_offset_mv: i16,
    pub per_core_offsets_mv: Vec<i16>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VfPoint {
    pub voltage_mv: u16,
    pub frequency_mhz: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuTuningConfig {
    pub core_offset_mhz: i16,
    pub vram_offset_mhz: i16,
    pub vf_lock_enabled: bool,
    pub locked_voltage_mv: u16,
    pub locked_freq_mhz: u16,
    pub vf_curve: Vec<VfPoint>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchdogState {
    pub armed: bool,
    pub boot_flag_dirty: bool,
    pub last_recovery_reason: Option<String>,
    pub whea_correctable_count: u32,
    pub whea_uncorrectable_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StressTestResult {
    pub passed: bool,
    pub duration_sec: u16,
    pub peak_temp_c: f32,
    pub whea_errors_detected: u32,
    pub notes: String,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MuxMode {
    MsHybrid,
    AdvancedOptimus,
    DiscreteOnly,
    IgpuEco,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ColorGamut {
    Srgb,
    DciP3,
    Native,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum OverdriveLevel {
    Off,
    Normal,
    Extreme,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayConfig {
    pub mux_mode: MuxMode,
    pub ac_refresh_hz: u16,
    pub battery_refresh_hz: u16,
    pub active_refresh_hz: u16,
    pub auto_switch_battery_hz: bool,
    pub overdrive: OverdriveLevel,
    pub color_gamut: ColorGamut,
    pub dgpu_power_rail_active: bool,
    pub pending_reboot: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum QosPriority {
    CriticalGame,
    RealtimeVoice,
    Normal,
    Throttled,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum NicInterface {
    Auto,
    Ethernet,
    Wifi,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QosProcessRule {
    pub exe_name: String,
    pub label: String,
    pub protocol: String,
    pub priority: QosPriority,
    pub assigned_nic: NicInterface,
    pub max_kbps: Option<u32>,
    pub tx_kbps: u32,
    pub rx_kbps: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NicSplitConfig {
    pub wfp_enabled: bool,
    pub split_routing_enabled: bool,
    pub auto_throttle_launchers: bool,
    pub ethernet_link_mbps: u32,
    pub wifi_link_mbps: u32,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ServiceSuspendState {
    Running,
    Suspended,
    Skipped,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BoostServiceEntry {
    pub service_name: String,
    pub display_name: String,
    pub category: String,
    pub ram_mb: u16,
    pub enabled_for_boost: bool,
    pub state: ServiceSuspendState,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BoostState {
    pub boost_active: bool,
    pub high_res_timer_active: bool,
    pub timer_resolution_ms: f32,
    pub reclaimed_ram_mb: u32,
    pub shader_cache_mb: u32,
    pub services: Vec<BoostServiceEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ForegroundProcessEvent {
    pub pid: u32,
    pub exe_name: String,
    pub window_title: String,
    pub matched_profile_id: Option<String>,
    pub timestamp_ms: u64,
}
