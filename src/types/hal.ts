export type ModuleId = 'lighting' | 'power' | 'boost' | 'shortcuts';

export type HalBackendKind = 'mock' | 'windows_native';

export type KeyboardLayoutKind =
  | 'laptop_4zone'
  | 'laptop_perkey_numpad'
  | 'tkl_80'
  | 'compact_75_65'
  | 'mini_60';

export type KeyboardBackendKind =
  | 'windows_lamp_array'
  | 'hp_omen_wmi_hid'
  | 'open_rgb_sdk'
  | 'qmk_via_hid'
  | 'preview_fallback';

export interface KeyboardBackendStatus {
  activeBackend: KeyboardBackendKind;
  connected: boolean;
  deviceName: string;
  statusLabel: string;
  hint: string;
  ledCount: number;
  packetsPerSec: number;
  probedBackends: string[];
}

export interface KeyboardSyncTestResult {
  ok: boolean;
  backend: KeyboardBackendKind;
  deviceName: string;
  message: string;
}

export interface HardwareCapabilities {
  omenHidOrWmi: boolean;
  openrgbSdk: boolean;
  nvidiaSmi: boolean;
  win32Battery: boolean;
  win32DisplayHz: boolean;
  win32ProcessWatcher: boolean;
  win32HighResTimer: boolean;
}

export interface SystemHardwareInfo {
  backend: HalBackendKind;
  manufacturer: string;
  model: string;
  cpuName: string;
  gpuName: string;
  coreCount: number;
  ramTotalMb: number;
  panelResolution: string;
  supportedRefreshRates: number[];
  capabilities: HardwareCapabilities;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export type SimpleEffectKind =
  | 'solid'
  | 'breathe'
  | 'smooth_wave'
  | 'keypress_ripple'
  | 'wasapi_fft'
  | 'battery_level';

export type ShaderKind =
  | 'solid'
  | 'linear_gradient'
  | 'radial_gradient'
  | 'dual_breathe'
  | 'plasma'
  | 'spiral_vortex'
  | 'starlight'
  | 'aurora'
  | 'wasapi_fft'
  | 'dxgi_ambilight'
  | 'thermal_reactive'
  | 'fps_drop_pulse'
  | 'keypress_ripple'
  | 'battery_level';

export type BlendMode = 'normal' | 'add' | 'multiply' | 'screen';
export type MaskScope = 'all' | 'laptop_only' | 'peripherals_only' | 'custom_zones';
export type AmbilightScene = 'cyber_city' | 'lava_core' | 'arctic_aurora';

export interface EffectBounds {
  enabled: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
}

export interface LightingLayer {
  id: string;
  name: string;
  shader: ShaderKind;
  blendMode: BlendMode;
  opacity: number;
  muted: boolean;
  solo: boolean;
  speed: number;
  scale: number;
  angleDeg: number;
  palette: string[];
  maskScope: MaskScope;
  customZoneIds: string[];
  ambilightScene: AmbilightScene;
  bounds: EffectBounds;
}

export type SpatialDeviceKind =
  | 'laptop_chassis'
  | 'mouse'
  | 'ram_kit'
  | 'light_strip'
  | 'ext_keyboard';

export interface SpatialLedZone {
  id: string;
  label: string;
  localX: number;
  localY: number;
  w: number;
  h: number;
  group: 'key' | 'lightbar' | 'logo' | 'mouse' | 'ram' | 'strip' | 'zone4';
  keyCode?: string;
}

export interface SpatialDevice {
  id: string;
  name: string;
  kind: SpatialDeviceKind;
  protocol: string;
  visible: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  rotationDeg: number;
  zones: SpatialLedZone[];
}

export interface LightingPowerRules {
  targetFps: 30 | 60;
  batteryDimEnabled: boolean;
  batteryDimPct: number;
  batteryDisableAll: boolean;
  turnOffOnSleep: boolean;
  masterBrightness: number;
  syncUiAccentToRgb: boolean;
  lockedAccentHex: string;
}

export interface LightingDriverStats {
  measuredFps: number;
  frameTimeMs: number;
  activeLedCount: number;
  packetsPerSec: number;
  bytesPerSec: number;
  openrgbConnected: boolean;
  wmiActive: boolean;
}

export interface LightingPreset {
  id: string;
  name: string;
  effect: SimpleEffectKind;
  primaryColor: string;
  secondaryColor: string;
  speed: number;
}

export type ShortcutScope = 'global' | 'in_app';

export interface ShortcutBinding {
  id: string;
  label: string;
  description: string;
  scope: ShortcutScope;
  accelerator: string;
  registered?: boolean;
}

export interface CornerNotification {
  id: number;
  title: string;
  detail: string;
  accentHex?: string;
}

export type PowerPreset = 'eco' | 'balanced' | 'performance' | 'custom';

export interface PowerLimits {
  preset: PowerPreset;
  cpuPl1Watts: number;
  cpuPl2Watts: number;
  turboTauSec: number;
  gpuTgpWatts: number;
  gpuDynamicBoostWatts: number;
  thermalThrottleC: number;
}

export interface FanPoint {
  tempC: number;
  dutyPct: number;
}

export interface FanCurveConfig {
  fanId: 'cpu' | 'gpu';
  presetName: string;
  points: FanPoint[];
  hysteresisC: number;
  spinUpDelayMs: number;
  zeroRpmEnabled: boolean;
  zeroRpmCutoffC: number;
}

export interface TelemetrySnapshot {
  timestampMs: number;
  cpuTempC: number;
  gpuTempC: number;
  cpuPackageW: number;
  gpuTgpW: number;
  cpuClocksMhz: number[];
  gpuClockMhz: number;
  vramUsedMb: number;
  vramTotalMb: number;
  ramUsedMb: number;
  ramStandbyMb: number;
  ramTotalMb: number;
  cpuFanRpm: number;
  gpuFanRpm: number;
  cpuFanDutyPct: number;
  gpuFanDutyPct: number;
  onBattery: boolean;
  batteryPct: number;
  batteryRateW: number;
  fps: number;
  fps1Low: number;
  fps01Low: number;
  frameTimeMs: number;
  pingMs: number;
  jitterMs: number;
  packetLossPct: number;
  appRamMb: number;
  appCpuPct: number;
}

export type CpuVendorMode = 'intel_fivr_msr' | 'amd_curve_optimizer';

export interface UndervoltConfig {
  vendorMode: CpuVendorMode;
  syncAllCores: boolean;
  globalOffsetMv: number;
  perCoreOffsetsMv: number[];
}

export interface VfPoint {
  voltageMv: number;
  frequencyMhz: number;
}

export interface GpuTuningConfig {
  coreOffsetMhz: number;
  vramOffsetMhz: number;
  vfLockEnabled: boolean;
  lockedVoltageMv: number;
  lockedFreqMhz: number;
  vfCurve: VfPoint[];
}

export interface WatchdogState {
  armed: boolean;
  bootFlagDirty: boolean;
  lastRecoveryReason: string | null;
  wheaCorrectableCount: number;
  wheaUncorrectableCount: number;
  stressRunning: boolean;
  stressProgressPct: number;
  lastValidationSummary: string | null;
}

export type MuxMode = 'ms_hybrid' | 'advanced_optimus' | 'discrete_only' | 'igpu_eco';
export type ColorGamut = 'srgb' | 'dci_p3' | 'native';
export type OverdriveLevel = 'off' | 'normal' | 'extreme';

export interface DisplayConfig {
  muxMode: MuxMode;
  acRefreshHz: number;
  batteryRefreshHz: number;
  activeRefreshHz: number;
  autoSwitchBatteryHz: boolean;
  overdrive: OverdriveLevel;
  colorGamut: ColorGamut;
  dgpuPowerRailActive: boolean;
  pendingReboot: boolean;
}

export type QosPriority = 'critical_game' | 'realtime_voice' | 'normal' | 'throttled';
export type NicInterface = 'auto' | 'ethernet' | 'wifi';

export interface QosProcessRule {
  exeName: string;
  label: string;
  protocol: 'UDP' | 'TCP';
  priority: QosPriority;
  assignedNic: NicInterface;
  maxKbps: number | null;
  txKbps: number;
  rxKbps: number;
}

export interface NicSplitConfig {
  wfpEnabled: boolean;
  splitRoutingEnabled: boolean;
  autoThrottleLaunchers: boolean;
  ethernetLinkMbps: number;
  wifiLinkMbps: number;
}

export type ServiceSuspendState = 'running' | 'suspended' | 'skipped';

export interface BoostServiceEntry {
  serviceName: string;
  displayName: string;
  category: string;
  ramMb: number;
  enabledForBoost: boolean;
  state: ServiceSuspendState;
}

export interface BoostState {
  boostActive: boolean;
  highResTimerActive: boolean;
  timerResolutionMs: number;
  reclaimedRamMb: number;
  shaderCacheMb: number;
  services: BoostServiceEntry[];
}

export type OsdLayoutMode = 'corner_cards' | 'compact_bar' | 'free_drag';
export type OsdWidgetId =
  | 'fps_counter'
  | 'frametime_graph'
  | 'cpu_metrics'
  | 'gpu_metrics'
  | 'memory_vram'
  | 'network_ping';

export interface OsdWidgetConfig {
  id: OsdWidgetId;
  label: string;
  enabled: boolean;
  xPct: number;
  yPct: number;
}

export interface OsdConfig {
  enabled: boolean;
  hotkey: string;
  layoutMode: OsdLayoutMode;
  opacityPct: number;
  scale: number;
  syncAccentToRgb: boolean;
  accentHex: string;
  presentMonHookActive: boolean;
  widgets: OsdWidgetConfig[];
}

export interface GameProfile {
  id: string;
  title: string;
  exeName: string;
  bannerAccent: string;
  lastPlayed: string;
  lightingPresetName: string;
  lightingPresetLayers: LightingLayer[];
  powerPreset: PowerPreset;
  powerLimits: PowerLimits;
  gpuCoreOffsetMhz: number;
  cpuUndervoltMv: number;
  muxMode: MuxMode;
  targetRefreshHz: number;
  qosAutoPrioritize: boolean;
  engageGameBooster: boolean;
  enableOsd: boolean;
}

export interface MacroStep {
  id: string;
  type: 'key_down' | 'key_up' | 'delay_ms';
  key?: string;
  delayMs?: number;
}

export interface MacroDefinition {
  id: string;
  name: string;
  repeatMode: 'once' | 'while_held' | 'toggle';
  steps: MacroStep[];
}

export interface KeyRemap {
  sourceButton: string;
  actionType: 'key' | 'macro' | 'profile_cycle' | 'dpi_cycle';
  targetValue: string;
}

export interface PeripheralConfig {
  selectedDeviceId: 'mouse_vector_pro' | 'kb_omen_65';
  mouse: {
    dpiStages: number[];
    activeStageIndex: number;
    pollingRateHz: 125 | 500 | 1000 | 2000 | 4000 | 8000;
    debounceMs: number;
    liftOffDistance: 'low' | 'medium' | 'high';
    angleSnapping: boolean;
    onboardSlot: 1 | 2 | 3;
    syncStatus: 'synced' | 'dirty' | 'syncing';
  };
  remaps: KeyRemap[];
  macros: MacroDefinition[];
}

export interface SimulationControls {
  workloadMode: 'idle' | 'gaming' | 'avx2_torture' | 'thermal_spike';
  loadPct: number;
  onBattery: boolean;
  fpsDipInjected: boolean;
  activeGameExe: string | null;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  module: string;
  message: string;
  severity: 'info' | 'warn' | 'alert';
}
