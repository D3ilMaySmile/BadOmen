import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AuditLogEntry,
  BoostState,
  ColorGamut,
  CornerNotification,
  DisplayConfig,
  FanCurveConfig,
  GameProfile,
  GpuTuningConfig,
  HalBackendKind,
  KeyboardBackendStatus,
  KeyboardLayoutKind,
  KeyboardSyncTestResult,
  LightingDriverStats,
  LightingLayer,
  LightingPowerRules,
  LightingPreset,
  ModuleId,
  MuxMode,
  NicSplitConfig,
  OsdConfig,
  OverdriveLevel,
  PeripheralConfig,
  PowerLimits,
  PowerPreset,
  QosProcessRule,
  ShortcutBinding,
  SimpleEffectKind,
  SimulationControls,
  SpatialDevice,
  SystemHardwareInfo,
  TelemetrySnapshot,
  UndervoltConfig,
  WatchdogState,
} from '../types/hal';
import {
  buildPrimaryKeyboardDevice,
  composeLightingFrame,
  createDefaultLightingLayers,
  createDefaultSpatialDevices,
  generateSyntheticFft,
} from '../services/rgbEngine';
import {
  createInitialPhysicsState,
  stepTelemetrySimulation,
  type PhysicsState,
} from '../services/telemetrySim';
import { halBridge, isTauriRuntime } from '../services/halBridge';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  timestampMs: Date.now(),
  cpuTempC: 51.2,
  gpuTempC: 46.5,
  cpuPackageW: 28.4,
  gpuTgpW: 16.2,
  cpuClocksMhz: [4850, 4810, 4750, 4700, 4650, 4610, 4560, 4520],
  gpuClockMhz: 1640,
  vramUsedMb: 2140,
  vramTotalMb: 8192,
  ramUsedMb: 9420,
  ramStandbyMb: 3840,
  ramTotalMb: 24576,
  cpuFanRpm: 2450,
  gpuFanRpm: 2520,
  cpuFanDutyPct: 26,
  gpuFanDutyPct: 28,
  onBattery: false,
  batteryPct: 94,
  batteryRateW: 16.4,
  fps: 180,
  fps1Low: 156,
  fps01Low: 138,
  frameTimeMs: 5.56,
  pingMs: 11.4,
  jitterMs: 1.2,
  packetLossPct: 0.0,
  appRamMb: 41.8,
  appCpuPct: 0.3,
};

const PRESET_POWER_LIMITS: Record<Exclude<PowerPreset, 'custom'>, PowerLimits> = {
  eco: {
    preset: 'eco',
    cpuPl1Watts: 25,
    cpuPl2Watts: 35,
    turboTauSec: 12,
    gpuTgpWatts: 55,
    gpuDynamicBoostWatts: 0,
    thermalThrottleC: 85,
  },
  balanced: {
    preset: 'balanced',
    cpuPl1Watts: 45,
    cpuPl2Watts: 65,
    turboTauSec: 28,
    gpuTgpWatts: 100,
    gpuDynamicBoostWatts: 15,
    thermalThrottleC: 95,
  },
  performance: {
    preset: 'performance',
    cpuPl1Watts: 65,
    cpuPl2Watts: 85,
    turboTauSec: 56,
    gpuTgpWatts: 100,
    gpuDynamicBoostWatts: 15,
    thermalThrottleC: 97,
  },
};

export const DEFAULT_LIGHTING_PRESETS: LightingPreset[] = [
  {
    id: 'crimson_pulse',
    name: 'Crimson Pulse',
    effect: 'breathe',
    primaryColor: '#FF1E3C',
    secondaryColor: '#2B070E',
    speed: 1.0,
  },
  {
    id: 'omen_wave',
    name: 'OMEN Wave',
    effect: 'smooth_wave',
    primaryColor: '#FF1E3C',
    secondaryColor: '#FF6B35',
    speed: 1.2,
  },
  {
    id: 'stealth_red',
    name: 'Stealth Matte Red',
    effect: 'solid',
    primaryColor: '#FF1E3C',
    secondaryColor: '#FF1E3C',
    speed: 1.0,
  },
  {
    id: 'tactical_ripple',
    name: 'Keypress Ripple',
    effect: 'keypress_ripple',
    primaryColor: '#FF1E3C',
    secondaryColor: '#FFFFFF',
    speed: 1.4,
  },
  {
    id: 'audio_reactive',
    name: 'Audio Reactive',
    effect: 'wasapi_fft',
    primaryColor: '#FF1E3C',
    secondaryColor: '#A855F7',
    speed: 1.3,
  },
  {
    id: 'battery_gauge',
    name: 'Battery Indicator',
    effect: 'battery_level',
    primaryColor: '#22C55E',
    secondaryColor: '#FF1E3C',
    speed: 1.0,
  },
];

export const DEFAULT_SHORTCUTS: ShortcutBinding[] = [
  {
    id: 'power_eco',
    label: 'Eco Mode',
    description: 'Switch power & fans to silent Eco mode',
    scope: 'global',
    accelerator: 'Ctrl+Alt+1',
    registered: false,
  },
  {
    id: 'power_balanced',
    label: 'Balanced Mode',
    description: 'Switch power & fans to Balanced mode',
    scope: 'global',
    accelerator: 'Ctrl+Alt+2',
    registered: false,
  },
  {
    id: 'power_performance',
    label: 'Performance Mode',
    description: 'Switch power & fans to max Performance mode',
    scope: 'global',
    accelerator: 'Ctrl+Alt+3',
    registered: false,
  },
  {
    id: 'lighting_cycle',
    label: 'Cycle Lighting Preset',
    description: 'Rotate through saved keyboard lighting presets',
    scope: 'global',
    accelerator: 'Ctrl+Alt+L',
    registered: false,
  },
  {
    id: 'brightness_up',
    label: 'Brightness +20%',
    description: 'Increase keyboard brightness in 20% steps',
    scope: 'global',
    accelerator: 'Ctrl+Alt+Up',
    registered: false,
  },
  {
    id: 'brightness_down',
    label: 'Brightness -20%',
    description: 'Decrease keyboard brightness in 20% steps',
    scope: 'global',
    accelerator: 'Ctrl+Alt+Down',
    registered: false,
  },
  {
    id: 'boost_toggle',
    label: 'Toggle Game Boost',
    description: 'Suspend/restore background bloat & purge standby RAM',
    scope: 'global',
    accelerator: 'Ctrl+Alt+B',
    registered: false,
  },
  {
    id: 'osd_toggle',
    label: 'Toggle FPS/Temp OSD',
    description: 'Toggle the minimal corner in-game telemetry overlay',
    scope: 'global',
    accelerator: 'Ctrl+Alt+O',
    registered: false,
  },
  {
    id: 'command_palette',
    label: 'Command Palette',
    description: 'Quick-search any preset, power mode, or setting',
    scope: 'in_app',
    accelerator: 'Ctrl+K',
  },
  {
    id: 'tab_1',
    label: 'Tab 1 — Lighting',
    description: 'Jump directly to Keyboard & RGB Studio',
    scope: 'in_app',
    accelerator: '1',
  },
  {
    id: 'tab_2',
    label: 'Tab 2 — Power & Fans',
    description: 'Jump directly to Eco / Balanced / Performance controls',
    scope: 'in_app',
    accelerator: '2',
  },
  {
    id: 'tab_3',
    label: 'Tab 3 — Game Boost',
    description: 'Jump directly to Game Boost, MUX & Display controls',
    scope: 'in_app',
    accelerator: '3',
  },
  {
    id: 'tab_4',
    label: 'Tab 4 — Shortcuts & Setup',
    description: 'Jump directly to Hotkey Customizer & Hardware Setup',
    scope: 'in_app',
    accelerator: '4',
  },
  {
    id: 'toggle_lighting_pause',
    label: 'Pause / Resume RGB',
    description: 'Freeze or resume live lighting animation',
    scope: 'in_app',
    accelerator: 'Space',
  },
  {
    id: 'cheat_sheet',
    label: 'Shortcut Cheat Sheet',
    description: 'Open or close keyboard shortcut help overlay',
    scope: 'in_app',
    accelerator: '?',
  },
  {
    id: 'close_overlay',
    label: 'Dismiss Modal / Drawer',
    description: 'Close Command Palette, Cheat Sheet, Tray, or Drawers',
    scope: 'in_app',
    accelerator: 'Escape',
  },
];

const INITIAL_KEYBOARD_BACKEND_STATUS: KeyboardBackendStatus = {
  activeBackend: 'preview_fallback',
  connected: false,
  deviceName: 'Preview Keyboard Canvas',
  statusLabel: 'Preview Mode — Check BIOS / Dynamic Lighting',
  hint: 'Checking Windows Dynamic Lighting (LampArray), HP OMEN HID, and OpenRGB SDK...',
  ledCount: 112,
  packetsPerSec: 0,
  probedBackends: ['Preview'],
};

function createGamePresetLayers(name: string, palette: string[], shader: LightingLayer['shader']): LightingLayer[] {
  return [
    {
      id: `preset_${name.toLowerCase().replace(/\s+/g, '_')}_base`,
      name: `${name} Base`,
      shader,
      blendMode: 'normal',
      opacity: 0.94,
      muted: false,
      solo: false,
      speed: 1.2,
      scale: 1.15,
      angleDeg: 35,
      palette,
      maskScope: 'all',
      customZoneIds: [],
      ambilightScene: 'cyber_city',
      bounds: { enabled: false, x: 420, y: 310, width: 420, height: 240, rotationDeg: 0 },
    },
    {
      id: `preset_${name.toLowerCase().replace(/\s+/g, '_')}_ripple`,
      name: 'Input Shockwave',
      shader: 'keypress_ripple',
      blendMode: 'add',
      opacity: 1,
      muted: false,
      solo: false,
      speed: 1.5,
      scale: 1,
      angleDeg: 0,
      palette: [palette[1] ?? '#FFFFFF', '#FFFFFF'],
      maskScope: 'all',
      customZoneIds: [],
      ambilightScene: 'lava_core',
      bounds: { enabled: false, x: 375, y: 345, width: 350, height: 200, rotationDeg: 0 },
    },
  ];
}

const DEFAULT_GAME_PROFILES: GameProfile[] = [
  {
    id: 'prof_cyberpunk',
    title: 'Cyberpunk 2077',
    exeName: 'Cyberpunk2077.exe',
    bannerAccent: '#FF1E3C',
    lastPlayed: '2h ago',
    lightingPresetName: 'Crimson Overdrive',
    lightingPresetLayers: createGamePresetLayers('Crimson Overdrive', ['#140307', '#FF1E3C', '#FF5E1A', '#FFFFFF'], 'dxgi_ambilight'),
    powerPreset: 'performance',
    powerLimits: PRESET_POWER_LIMITS.performance,
    gpuCoreOffsetMhz: 150,
    cpuUndervoltMv: -25,
    muxMode: 'discrete_only',
    targetRefreshHz: 180,
    qosAutoPrioritize: false,
    engageGameBooster: true,
    enableOsd: true,
  },
  {
    id: 'prof_valorant',
    title: 'VALORANT',
    exeName: 'VALORANT-Win64-Shipping.exe',
    bannerAccent: '#FF4655',
    lastPlayed: 'Yesterday',
    lightingPresetName: 'Tactical Crimson',
    lightingPresetLayers: createGamePresetLayers('Tactical Crimson', ['#120306', '#FF1E3C', '#FF5E1A'], 'linear_gradient'),
    powerPreset: 'performance',
    powerLimits: { ...PRESET_POWER_LIMITS.performance, gpuTgpWatts: 100 },
    gpuCoreOffsetMhz: 120,
    cpuUndervoltMv: -25,
    muxMode: 'advanced_optimus',
    targetRefreshHz: 180,
    qosAutoPrioritize: true,
    engageGameBooster: true,
    enableOsd: true,
  },
  {
    id: 'prof_cs2',
    title: 'Counter-Strike 2',
    exeName: 'cs2.exe',
    bannerAccent: '#F97316',
    lastPlayed: '3d ago',
    lightingPresetName: 'Audio Spectrum Pulse',
    lightingPresetLayers: createGamePresetLayers('CS2 Spectrum', ['#0C0406', '#FF1E3C', '#F97316', '#FFFFFF'], 'wasapi_fft'),
    powerPreset: 'performance',
    powerLimits: PRESET_POWER_LIMITS.performance,
    gpuCoreOffsetMhz: 135,
    cpuUndervoltMv: -20,
    muxMode: 'advanced_optimus',
    targetRefreshHz: 180,
    qosAutoPrioritize: true,
    engageGameBooster: true,
    enableOsd: true,
  },
  {
    id: 'prof_elden',
    title: 'Elden Ring',
    exeName: 'eldenring.exe',
    bannerAccent: '#DC2626',
    lastPlayed: '5d ago',
    lightingPresetName: 'Bloodflame Plasma',
    lightingPresetLayers: createGamePresetLayers('Bloodflame', ['#120305', '#991B1B', '#EF4444', '#F97316'], 'plasma'),
    powerPreset: 'balanced',
    powerLimits: PRESET_POWER_LIMITS.balanced,
    gpuCoreOffsetMhz: 90,
    cpuUndervoltMv: -15,
    muxMode: 'advanced_optimus',
    targetRefreshHz: 120,
    qosAutoPrioritize: false,
    engageGameBooster: true,
    enableOsd: false,
  },
];

interface DesktopBaselineSnapshot {
  layers: LightingLayer[];
  powerLimits: PowerLimits;
  undervolt: UndervoltConfig;
  gpuTuning: GpuTuningConfig;
  display: DisplayConfig;
  boostActive: boolean;
  osdEnabled: boolean;
}

export interface TelemetryHistoryPoint {
  t: number;
  cpuTempC: number;
  gpuTempC: number;
  cpuPackageW: number;
  gpuTgpW: number;
  pingMs: number;
  basePingMs: number;
  jitterMs: number;
  frameTimeMs: number;
  fps: number;
}

interface BadOmenContextValue {
  activeModule: ModuleId;
  setActiveModule: (id: ModuleId) => void;
  backendKind: HalBackendKind;
  hardwareInfo: SystemHardwareInfo | null;
  trayOpen: boolean;
  setTrayOpen: (open: boolean) => void;
  simDrawerOpen: boolean;
  setSimDrawerOpen: (open: boolean) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  cheatSheetOpen: boolean;
  setCheatSheetOpen: (open: boolean) => void;
  cornerNotification: CornerNotification | null;
  showCornerNotification: (notice: Omit<CornerNotification, 'id'>) => void;
  advancedOpen: Record<'lighting' | 'power' | 'boost', boolean>;
  toggleAdvancedDrawer: (tab: 'lighting' | 'power' | 'boost') => void;

  // Dynamic UI Accent synced to RGB
  liveRgbAccentHex: string;
  setLiveRgbAccentHex: (hex: string) => void;
  effectiveAccentHex: string;

  // Telemetry & History
  telemetry: TelemetrySnapshot;
  history: TelemetryHistoryPoint[];

  // Module 1: Lighting Studio & Universal Keyboard Compatibility
  devices: SpatialDevice[];
  setDevices: React.Dispatch<React.SetStateAction<SpatialDevice[]>>;
  layers: LightingLayer[];
  setLayers: React.Dispatch<React.SetStateAction<LightingLayer[]>>;
  lightingPowerRules: LightingPowerRules;
  setLightingPowerRules: React.Dispatch<React.SetStateAction<LightingPowerRules>>;
  lightingDriverStats: LightingDriverStats;
  setLightingDriverStats: React.Dispatch<React.SetStateAction<LightingDriverStats>>;
  micAudioActive: boolean;
  setMicAudioActive: (active: boolean) => void;
  keyboardLayout: KeyboardLayoutKind;
  setKeyboardLayout: (layout: KeyboardLayoutKind) => void;
  lightingPresets: LightingPreset[];
  activeLightingPresetId: string;
  simpleEffect: SimpleEffectKind;
  simplePrimaryColor: string;
  simpleSecondaryColor: string;
  simpleSpeed: number;
  applySimpleEffect: (
    effect: SimpleEffectKind,
    primaryColor?: string,
    secondaryColor?: string,
    speed?: number,
    clearPreset?: boolean
  ) => void;
  selectLightingPreset: (presetId: string, showToast?: boolean) => void;
  cycleLightingPreset: () => void;
  adjustBrightness: (deltaPct: number, showToast?: boolean) => void;
  isLightingPaused: boolean;
  setIsLightingPaused: React.Dispatch<React.SetStateAction<boolean>>;
  toggleLightingPaused: () => void;
  customKeyColors: Record<string, string>;
  paintKeyColor: (zoneId: string, colorHex: string) => void;
  clearKeyColor: (zoneId: string) => void;
  clearCustomKeyColors: () => void;
  keyboardBackendStatus: KeyboardBackendStatus;
  setKeyboardBackendStatus: React.Dispatch<React.SetStateAction<KeyboardBackendStatus>>;
  refreshKeyboardBackend: () => Promise<KeyboardBackendStatus | null>;
  syncTestSweepActive: boolean;
  syncTestResult: KeyboardSyncTestResult | null;
  runTestKeyboardSync: () => Promise<KeyboardSyncTestResult | null>;

  // Keyboard Shortcuts & Global Hotkeys
  shortcuts: ShortcutBinding[];
  rebindShortcut: (id: string, accelerator: string) => Promise<void>;
  resetShortcutsToDefault: () => Promise<void>;

  // Module 2: Thermals & Power
  powerLimits: PowerLimits;
  selectPowerPreset: (preset: Exclude<PowerPreset, 'custom'>, showToast?: boolean) => void;
  updatePowerLimits: (partial: Partial<PowerLimits>) => void;
  cpuFanCurve: FanCurveConfig;
  gpuFanCurve: FanCurveConfig;
  updateFanCurve: (curve: FanCurveConfig) => void;

  // Module 3: Undervolt, GPU & Watchdog
  undervolt: UndervoltConfig;
  updateUndervolt: (next: UndervoltConfig) => void;
  gpuTuning: GpuTuningConfig;
  updateGpuTuning: (next: GpuTuningConfig) => void;
  watchdog: WatchdogState;
  toggleWatchdogArmed: (armed: boolean) => void;
  runTransientStressTest: () => void;
  simulateWatchdogCrashTrip: () => void;

  // Module 4: Display & MUX
  display: DisplayConfig;
  setMuxMode: (mode: MuxMode) => void;
  updatePanelControls: (
    acHz: DisplayConfig['acRefreshHz'],
    batHz: DisplayConfig['batteryRefreshHz'],
    autoSwitch: boolean,
    overdrive: OverdriveLevel,
    gamut: ColorGamut
  ) => void;

  // Module 5 & 6: Network QoS & Booster
  nicSplit: NicSplitConfig;
  updateNicSplit: (next: NicSplitConfig) => void;
  qosRules: QosProcessRule[];
  updateQosRule: (rule: QosProcessRule) => void;
  boost: BoostState;
  toggleBoost: (enabled: boolean) => void;
  toggleBoostService: (serviceName: string) => void;
  toggleHighResTimer: (enabled: boolean) => void;
  purgeStandbyRam: () => void;
  cleanShaderCache: () => void;

  // Module 7: OSD Overlay
  osd: OsdConfig;
  setOsd: React.Dispatch<React.SetStateAction<OsdConfig>>;

  // Module 8: Profiles & Peripherals
  profiles: GameProfile[];
  addGameProfile: (profile: GameProfile) => void;
  updateGameProfile: (profile: GameProfile) => void;
  deleteGameProfile: (id: string) => void;
  activeProfileId: string | null;
  launchGameProfile: (exeName: string) => void;
  exitActiveGame: () => void;

  peripherals: PeripheralConfig;
  setPeripherals: React.Dispatch<React.SetStateAction<PeripheralConfig>>;
  syncPeripheralsOnboard: () => void;

  // Simulation & Audit Logs
  sim: SimulationControls;
  setSimWorkloadMode: (mode: SimulationControls['workloadMode']) => void;
  setOnBattery: (onBattery: boolean) => void;
  setFpsDipInjected: (dip: boolean) => void;
  auditLogs: AuditLogEntry[];
  pushAuditLog: (module: string, message: string, severity?: AuditLogEntry['severity']) => void;
}

const BadOmenContext = createContext<BadOmenContextValue | null>(null);

export const BadOmenProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeModule, setActiveModule] = useState<ModuleId>('lighting');
  const [backendKind, setBackendKind] = useState<HalBackendKind>('mock');
  const [hardwareInfo, setHardwareInfo] = useState<SystemHardwareInfo | null>(null);
  const [trayOpen, setTrayOpen] = useState(false);
  const [simDrawerOpen, setSimDrawerOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
  const [cornerNotification, setCornerNotification] = useState<CornerNotification | null>(null);
  const cornerTimerRef = useRef<number | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState<Record<'lighting' | 'power' | 'boost', boolean>>({
    lighting: false,
    power: false,
    boost: false,
  });
  const [liveRgbAccentHex, setLiveRgbAccentHex] = useState('#FF1E3C');

  // Module 1 & Universal Keyboard Lighting
  const [keyboardLayout, setKeyboardLayoutState] = useState<KeyboardLayoutKind>('laptop_4zone');
  const [devices, setDevices] = useState<SpatialDevice[]>(() => createDefaultSpatialDevices('laptop_4zone'));
  const [layers, setLayers] = useState<LightingLayer[]>(() => createDefaultLightingLayers());
  const [lightingPresets] = useState<LightingPreset[]>(DEFAULT_LIGHTING_PRESETS);
  const [activeLightingPresetId, setActiveLightingPresetId] = useState<string>('omen_wave');
  const [simpleEffect, setSimpleEffect] = useState<SimpleEffectKind>('smooth_wave');
  const [simplePrimaryColor, setSimplePrimaryColor] = useState<string>('#FF1E3C');
  const [simpleSecondaryColor, setSimpleSecondaryColor] = useState<string>('#FF6B35');
  const [simpleSpeed, setSimpleSpeed] = useState<number>(1.2);
  const [isLightingPaused, setIsLightingPaused] = useState<boolean>(false);
  const [customKeyColors, setCustomKeyColors] = useState<Record<string, string>>({});
  const [keyboardBackendStatus, setKeyboardBackendStatus] = useState<KeyboardBackendStatus>(
    INITIAL_KEYBOARD_BACKEND_STATUS
  );
  const [syncTestSweepActive, setSyncTestSweepActive] = useState<boolean>(false);
  const [syncTestResult, setSyncTestResult] = useState<KeyboardSyncTestResult | null>(null);
  const [shortcuts, setShortcuts] = useState<ShortcutBinding[]>(DEFAULT_SHORTCUTS);
  const [lightingPowerRules, setLightingPowerRules] = useState<LightingPowerRules>({
    targetFps: 60,
    batteryDimEnabled: true,
    batteryDimPct: 35,
    batteryDisableAll: false,
    turnOffOnSleep: true,
    masterBrightness: 90,
    syncUiAccentToRgb: false,
    lockedAccentHex: '#FF1E3C',
  });
  const [lightingDriverStats, setLightingDriverStats] = useState<LightingDriverStats>({
    measuredFps: 60,
    frameTimeMs: 16.6,
    activeLedCount: 112,
    packetsPerSec: 120,
    bytesPerSec: 40320,
    openrgbConnected: true,
    wmiActive: true,
  });
  const [micAudioActive, setMicAudioActive] = useState(false);

  // Module 2
  const [powerLimits, setPowerLimits] = useState<PowerLimits>(PRESET_POWER_LIMITS.balanced);
  const [cpuFanCurve, setCpuFanCurve] = useState<FanCurveConfig>({
    fanId: 'cpu',
    presetName: 'Balanced Zero-RPM',
    points: [
      { tempC: 40, dutyPct: 0 },
      { tempC: 52, dutyPct: 28 },
      { tempC: 65, dutyPct: 48 },
      { tempC: 78, dutyPct: 74 },
      { tempC: 90, dutyPct: 100 },
    ],
    hysteresisC: 3,
    spinUpDelayMs: 800,
    zeroRpmEnabled: true,
    zeroRpmCutoffC: 46,
  });
  const [gpuFanCurve, setGpuFanCurve] = useState<FanCurveConfig>({
    fanId: 'gpu',
    presetName: 'Balanced Zero-RPM',
    points: [
      { tempC: 42, dutyPct: 0 },
      { tempC: 55, dutyPct: 32 },
      { tempC: 68, dutyPct: 56 },
      { tempC: 80, dutyPct: 82 },
      { tempC: 88, dutyPct: 100 },
    ],
    hysteresisC: 3,
    spinUpDelayMs: 600,
    zeroRpmEnabled: true,
    zeroRpmCutoffC: 48,
  });

  // Module 3
  const [undervolt, setUndervolt] = useState<UndervoltConfig>({
    vendorMode: 'amd_curve_optimizer',
    syncAllCores: true,
    globalOffsetMv: -20,
    perCoreOffsetsMv: [-20, -20, -20, -20, -20, -20, -20, -20],
  });
  const [gpuTuning, setGpuTuning] = useState<GpuTuningConfig>({
    coreOffsetMhz: 120,
    vramOffsetMhz: 450,
    vfLockEnabled: false,
    lockedVoltageMv: 935,
    lockedFreqMhz: 2535,
    vfCurve: [
      { voltageMv: 725, frequencyMhz: 1410 },
      { voltageMv: 800, frequencyMhz: 1860 },
      { voltageMv: 875, frequencyMhz: 2235 },
      { voltageMv: 935, frequencyMhz: 2535 },
      { voltageMv: 1000, frequencyMhz: 2670 },
      { voltageMv: 1065, frequencyMhz: 2745 },
    ],
  });
  const [watchdog, setWatchdog] = useState<WatchdogState>({
    armed: true,
    bootFlagDirty: false,
    lastRecoveryReason: null,
    wheaCorrectableCount: 0,
    wheaUncorrectableCount: 0,
    stressRunning: false,
    stressProgressPct: 0,
    lastValidationSummary: 'Last boot clean • 0 WHEA hardware errors logged.',
  });

  // Module 4
  const [display, setDisplay] = useState<DisplayConfig>({
    muxMode: 'advanced_optimus',
    acRefreshHz: 180,
    batteryRefreshHz: 60,
    activeRefreshHz: 180,
    autoSwitchBatteryHz: true,
    overdrive: 'normal',
    colorGamut: 'dci_p3',
    dgpuPowerRailActive: true,
    pendingReboot: false,
  });

  // Module 5 & 6
  const [nicSplit, setNicSplit] = useState<NicSplitConfig>({
    wfpEnabled: true,
    splitRoutingEnabled: true,
    autoThrottleLaunchers: true,
    ethernetLinkMbps: 2500,
    wifiLinkMbps: 2400,
  });
  const [qosRules, setQosRules] = useState<QosProcessRule[]>([
    {
      exeName: 'VALORANT-Win64-Shipping.exe',
      label: 'Valorant (128Hz UDP)',
      protocol: 'UDP',
      priority: 'critical_game',
      assignedNic: 'ethernet',
      maxKbps: null,
      txKbps: 420,
      rxKbps: 880,
    },
    {
      exeName: 'Discord.exe',
      label: 'Discord Voice',
      protocol: 'UDP',
      priority: 'realtime_voice',
      assignedNic: 'ethernet',
      maxKbps: null,
      txKbps: 96,
      rxKbps: 134,
    },
    {
      exeName: 'steam.exe',
      label: 'Steam Content CDN',
      protocol: 'TCP',
      priority: 'throttled',
      assignedNic: 'wifi',
      maxKbps: 4096,
      txKbps: 120,
      rxKbps: 3820,
    },
    {
      exeName: 'OneDrive.exe',
      label: 'OneDrive Cloud Sync',
      protocol: 'TCP',
      priority: 'throttled',
      assignedNic: 'wifi',
      maxKbps: 512,
      txKbps: 18,
      rxKbps: 92,
    },
    {
      exeName: 'svchost.exe (wuauserv)',
      label: 'Windows Update Delivery',
      protocol: 'TCP',
      priority: 'throttled',
      assignedNic: 'wifi',
      maxKbps: 256,
      txKbps: 12,
      rxKbps: 44,
    },
  ]);

  const [boost, setBoost] = useState<BoostState>({
    boostActive: false,
    highResTimerActive: false,
    timerResolutionMs: 15.625,
    reclaimedRamMb: 0,
    shaderCacheMb: 2840,
    services: [
      {
        serviceName: 'wuauserv',
        displayName: 'Windows Update',
        category: 'OS Updater',
        ramMb: 245,
        enabledForBoost: true,
        state: 'running',
      },
      {
        serviceName: 'WSearch',
        displayName: 'Windows Search Indexer',
        category: 'Disk I/O',
        ramMb: 310,
        enabledForBoost: true,
        state: 'running',
      },
      {
        serviceName: 'DiagTrack',
        displayName: 'Connected User Experiences & Telemetry',
        category: 'Telemetry',
        ramMb: 118,
        enabledForBoost: true,
        state: 'running',
      },
      {
        serviceName: 'OneDriveSync',
        displayName: 'OneDrive Background Sync',
        category: 'Cloud Sync',
        ramMb: 184,
        enabledForBoost: true,
        state: 'running',
      },
      {
        serviceName: 'GameBarPresenceWriter',
        displayName: 'Xbox Game Bar Overlay',
        category: 'Overlay',
        ramMb: 94,
        enabledForBoost: true,
        state: 'running',
      },
    ],
  });

  // Module 7: OSD
  const [osd, setOsd] = useState<OsdConfig>({
    enabled: true,
    hotkey: 'Alt + R',
    layoutMode: 'corner_cards',
    opacityPct: 86,
    scale: 1,
    syncAccentToRgb: false,
    accentHex: '#FF1E3C',
    presentMonHookActive: true,
    widgets: [
      { id: 'fps_counter', label: 'FPS + 1%/0.1% Lows', enabled: true, xPct: 3, yPct: 4 },
      { id: 'frametime_graph', label: 'Frame-Time Graph', enabled: true, xPct: 3, yPct: 24 },
      { id: 'cpu_metrics', label: 'CPU Temp / W / GHz', enabled: true, xPct: 73, yPct: 4 },
      { id: 'gpu_metrics', label: 'GPU Temp / TGP / MHz', enabled: true, xPct: 73, yPct: 23 },
      { id: 'memory_vram', label: 'VRAM & RAM Footprint', enabled: true, xPct: 73, yPct: 42 },
      { id: 'network_ping', label: 'Ping / Jitter / Loss', enabled: true, xPct: 3, yPct: 84 },
    ],
  });

  // Module 8: Profiles & Peripherals
  const [profiles, setProfiles] = useState<GameProfile[]>(DEFAULT_GAME_PROFILES);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const baselineRef = useRef<DesktopBaselineSnapshot | null>(null);

  const [peripherals, setPeripherals] = useState<PeripheralConfig>({
    selectedDeviceId: 'mouse_vector_pro',
    mouse: {
      dpiStages: [400, 800, 1600, 3200, 6400],
      activeStageIndex: 1,
      pollingRateHz: 4000,
      debounceMs: 2,
      liftOffDistance: 'low',
      angleSnapping: false,
      onboardSlot: 1,
      syncStatus: 'synced',
    },
    remaps: [
      { sourceButton: 'Mouse Button 4 (Back)', actionType: 'macro', targetValue: 'Quick Ping + Callout' },
      { sourceButton: 'Mouse Button 5 (Forward)', actionType: 'key', targetValue: 'KeyV (Push-to-Talk)' },
      { sourceButton: 'DPI Top Button', actionType: 'dpi_cycle', targetValue: 'Cycle 5 DPI Stages' },
      { sourceButton: 'FN + F11', actionType: 'profile_cycle', targetValue: 'Cycle Power Preset' },
    ],
    macros: [
      {
        id: 'macro_ping',
        name: 'Quick Ping + Callout',
        repeatMode: 'once',
        steps: [
          { id: 's1', type: 'key_down', key: 'KeyZ' },
          { id: 's2', type: 'delay_ms', delayMs: 12 },
          { id: 's3', type: 'key_up', key: 'KeyZ' },
          { id: 's4', type: 'delay_ms', delayMs: 8 },
          { id: 's5', type: 'key_down', key: 'MouseLeft' },
          { id: 's6', type: 'delay_ms', delayMs: 14 },
          { id: 's7', type: 'key_up', key: 'MouseLeft' },
        ],
      },
      {
        id: 'macro_bhop',
        name: 'Scroll Jump Pulse',
        repeatMode: 'while_held',
        steps: [
          { id: 'b1', type: 'key_down', key: 'Space' },
          { id: 'b2', type: 'delay_ms', delayMs: 18 },
          { id: 'b3', type: 'key_up', key: 'Space' },
          { id: 'b4', type: 'delay_ms', delayMs: 22 },
        ],
      },
    ],
  });

  // Simulation & Telemetry state
  const [sim, setSim] = useState<SimulationControls>({
    workloadMode: 'idle',
    loadPct: 24,
    onBattery: false,
    fpsDipInjected: false,
    activeGameExe: null,
  });

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [history, setHistory] = useState<TelemetryHistoryPoint[]>(() =>
    Array.from({ length: 48 }, (_, i) => ({
      t: i,
      cpuTempC: 50 + Math.sin(i * 0.25) * 1.4,
      gpuTempC: 46 + Math.cos(i * 0.22) * 1.1,
      cpuPackageW: 27 + Math.sin(i * 0.3) * 2.5,
      gpuTgpW: 16 + Math.cos(i * 0.3) * 1.8,
      pingMs: 11.4 + Math.abs(Math.sin(i * 0.4)) * 1.8,
      basePingMs: 23.2 + Math.abs(Math.sin(i * 0.35)) * 4.5,
      jitterMs: 1.2,
      frameTimeMs: 5.56,
      fps: 180,
    }))
  );

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([
    {
      id: 'log_boot',
      timestamp: '12:20:01',
      module: 'HAL_INIT',
      message: 'HAL initialized in Simulation Mode • Watchdog clean-boot signature verified.',
      severity: 'info',
    },
  ]);

  const pushAuditLog = useCallback(
    (module: string, message: string, severity: AuditLogEntry['severity'] = 'info') => {
      const now = new Date();
      const timestamp = now.toTimeString().slice(0, 8);
      setAuditLogs((prev) => [
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp,
          module,
          message,
          severity,
        },
        ...prev.slice(0, 29),
      ]);
    },
    []
  );

  useEffect(() => {
    void halBridge.getBackendKind().then(setBackendKind);
    void halBridge.detectKeyboardBackend().then((kb) => {
      if (kb) {
        setKeyboardBackendStatus(kb);
        pushAuditLog(
          'RGB_HW',
          `Keyboard RGB detector: ${kb.statusLabel} (${kb.probedBackends.join(', ')}).`
        );
      }
    });
    void halBridge.getSystemHardwareInfo().then((info) => {
      if (info) {
        setHardwareInfo(info);
        if (info.supportedRefreshRates.length > 0) {
          const maxHz = Math.max(...info.supportedRefreshRates);
          setDisplay((prev) => ({
            ...prev,
            acRefreshHz: maxHz,
            activeRefreshHz: maxHz,
          }));
        }
        pushAuditLog(
          'HAL_HW',
          `Detected ${info.manufacturer} ${info.model} • ${info.cpuName} • ${info.gpuName} • ${info.panelResolution}.`
        );
      }
    });

    // Hydrate persisted v3 state from AppData (Tauri) or localStorage (Browser)
    const hydrate = async () => {
      let initialShortcuts = DEFAULT_SHORTCUTS;
      try {
        const raw =
          (await halBridge.loadPersistedState()) ??
          window.localStorage.getItem('bad_omen_ui_state_v3');
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<{
            keyboardLayout: KeyboardLayoutKind;
            activeLightingPresetId: string;
            simpleEffect: SimpleEffectKind;
            simplePrimaryColor: string;
            simpleSecondaryColor: string;
            simpleSpeed: number;
            customKeyColors: Record<string, string>;
            shortcuts: ShortcutBinding[];
            layers: LightingLayer[];
            lightingPowerRules: LightingPowerRules;
            powerLimits: PowerLimits;
            cpuFanCurve: FanCurveConfig;
            gpuFanCurve: FanCurveConfig;
            profiles: GameProfile[];
            peripherals: PeripheralConfig;
            osd: OsdConfig;
          }>;
          if (parsed.keyboardLayout) {
            setKeyboardLayoutState(parsed.keyboardLayout);
            setDevices(createDefaultSpatialDevices(parsed.keyboardLayout));
          }
          if (parsed.activeLightingPresetId !== undefined) {
            setActiveLightingPresetId(parsed.activeLightingPresetId);
          }
          if (parsed.simpleEffect) setSimpleEffect(parsed.simpleEffect);
          if (parsed.simplePrimaryColor) setSimplePrimaryColor(parsed.simplePrimaryColor);
          if (parsed.simpleSecondaryColor) setSimpleSecondaryColor(parsed.simpleSecondaryColor);
          if (typeof parsed.simpleSpeed === 'number') setSimpleSpeed(parsed.simpleSpeed);
          if (parsed.customKeyColors) setCustomKeyColors(parsed.customKeyColors);
          if (parsed.shortcuts?.length) {
            const savedMap = new Map(parsed.shortcuts.map((s) => [s.id, s]));
            initialShortcuts = DEFAULT_SHORTCUTS.map((def) => {
              const saved = savedMap.get(def.id);
              return saved ? { ...def, accelerator: saved.accelerator } : def;
            });
          }
          if (parsed.layers?.length) setLayers(parsed.layers);
          if (parsed.lightingPowerRules) {
            setLightingPowerRules((prev) => ({
              ...prev,
              ...parsed.lightingPowerRules,
              syncUiAccentToRgb: parsed.lightingPowerRules?.syncUiAccentToRgb ?? false,
            }));
          }
          if (parsed.powerLimits) setPowerLimits(parsed.powerLimits);
          if (parsed.cpuFanCurve) setCpuFanCurve(parsed.cpuFanCurve);
          if (parsed.gpuFanCurve) setGpuFanCurve(parsed.gpuFanCurve);
          if (parsed.profiles?.length) setProfiles(parsed.profiles);
          if (parsed.peripherals) setPeripherals(parsed.peripherals);
          if (parsed.osd) setOsd(parsed.osd);
        }
      } catch {
        // ignore corrupt saved state
      }

      const synced = await halBridge.registerGlobalShortcuts(initialShortcuts);
      setShortcuts(synced ?? initialShortcuts);
    };
    void hydrate();
  }, [pushAuditLog]);

  // Refs for physics step & Tauri event callbacks without restarting listeners
  const physicsRef = useRef<PhysicsState>(createInitialPhysicsState());
  const launchGameProfileRef = useRef<(exe: string) => void>(() => {});
  const selectPowerPresetRef = useRef<(p: Exclude<PowerPreset, 'custom'>, showToast?: boolean) => void>(() => {});
  const setMuxModeRef = useRef<(m: MuxMode) => void>(() => {});
  const cycleLightingPresetRef = useRef<() => void>(() => {});
  const adjustBrightnessRef = useRef<(delta: number, showToast?: boolean) => void>(() => {});
  const toggleBoostShortcutRef = useRef<() => void>(() => {});
  const toggleOsdShortcutRef = useRef<() => void>(() => {});
  const latestParamsRef = useRef({
    limits: powerLimits,
    cpuCurve: cpuFanCurve,
    gpuCurve: gpuFanCurve,
    undervolt,
    gpuTuning,
    display,
    nicSplit,
    sim,
    boost,
    telemetry,
  });

  latestParamsRef.current = {
    limits: powerLimits,
    cpuCurve: cpuFanCurve,
    gpuCurve: gpuFanCurve,
    undervolt,
    gpuTuning,
    display,
    nicSplit,
    sim,
    boost,
    telemetry,
  };

  useEffect(() => {
    const runningNative = isTauriRuntime();
    let unlistenTelemetry: (() => void) | null = null;
    let unlistenFg: (() => void) | null = null;
    let unlistenTray: (() => void) | null = null;
    let unlistenShortcut: (() => void) | null = null;

    if (runningNative) {
      void halBridge
        .onTelemetryTick((payload) => {
          const cur = latestParamsRef.current;
          // Use real Windows/WMI/sysinfo telemetry when idle, or blend simulation triggers if injected
          const snap = payload.snapshot;
          const cpuDutyDerived =
            snap.cpuFanRpm <= 0
              ? 0
              : Math.min(100, Math.max(0, Math.round((snap.cpuFanRpm - 1500) / 40)));
          const gpuDutyDerived =
            snap.gpuFanRpm <= 0
              ? 0
              : Math.min(100, Math.max(0, Math.round((snap.gpuFanRpm - 1500) / 40)));
          const merged: TelemetrySnapshot = cur.sim.fpsDipInjected
            ? {
                ...snap,
                cpuFanDutyPct: snap.cpuFanDutyPct ?? cpuDutyDerived,
                gpuFanDutyPct: snap.gpuFanDutyPct ?? gpuDutyDerived,
                fps: 36,
                fps1Low: 24,
                fps01Low: 18,
                frameTimeMs: 27.8,
              }
            : {
                ...snap,
                fps1Low: snap.fps1Low ?? Math.round(snap.fps * 0.8),
                fps01Low: snap.fps01Low ?? Math.round(snap.fps * 0.68),
                cpuFanDutyPct: snap.cpuFanDutyPct ?? cpuDutyDerived,
                gpuFanDutyPct: snap.gpuFanDutyPct ?? gpuDutyDerived,
              };
          setTelemetry(merged);
          setHistory((prev) => [
            ...prev.slice(-59),
            {
              t: (prev[prev.length - 1]?.t ?? 0) + 1,
              cpuTempC: merged.cpuTempC,
              gpuTempC: merged.gpuTempC,
              cpuPackageW: merged.cpuPackageW,
              gpuTgpW: merged.gpuTgpW,
              pingMs: merged.pingMs,
              basePingMs: Math.round((merged.pingMs * 1.85 + 3.0) * 10) / 10,
              jitterMs: merged.jitterMs,
              frameTimeMs: merged.frameTimeMs,
              fps: merged.fps,
            },
          ]);
        })
        .then((fn) => {
          unlistenTelemetry = fn;
        });

      void halBridge
        .onForegroundChanged((payload) => {
          const exe = payload.process?.exeName;
          if (!exe) return;
          const lower = exe.toLowerCase();
          if (lower === 'bad-omen.exe') return;
          // Auto-trigger matching game profile when user launches a real .exe on their laptop
          setProfiles((currentProfiles) => {
            const match = currentProfiles.find((p) => p.exeName.toLowerCase() === lower);
            if (match) {
              window.setTimeout(() => launchGameProfileRef.current(match.exeName), 0);
            }
            return currentProfiles;
          });
        })
        .then((fn) => {
          unlistenFg = fn;
        });

      void halBridge
        .onTrayQuickAction((payload) => {
          if (payload.action === 'power') {
            const p = payload.value as Exclude<PowerPreset, 'custom'>;
            if (p === 'eco' || p === 'balanced' || p === 'performance') {
              selectPowerPresetRef.current(p, true);
            }
          } else if (payload.action === 'mux') {
            setMuxModeRef.current(payload.value as MuxMode);
          } else if (payload.action === 'rgb' && payload.value === 'toggle') {
            setLightingPowerRules((prev) => ({
              ...prev,
              masterBrightness: prev.masterBrightness > 0 ? 0 : 90,
            }));
          } else if (payload.action === 'rgb' && payload.value === 'cycle') {
            cycleLightingPresetRef.current();
          } else if (payload.action === 'tray' && payload.value === 'open_popover') {
            setTrayOpen(true);
          }
        })
        .then((fn) => {
          unlistenTray = fn;
        });

      void halBridge
        .onGlobalShortcut((payload) => {
          switch (payload.id) {
            case 'power_eco':
              selectPowerPresetRef.current('eco', true);
              break;
            case 'power_balanced':
              selectPowerPresetRef.current('balanced', true);
              break;
            case 'power_performance':
              selectPowerPresetRef.current('performance', true);
              break;
            case 'lighting_cycle':
              cycleLightingPresetRef.current();
              break;
            case 'brightness_up':
              adjustBrightnessRef.current(20, true);
              break;
            case 'brightness_down':
              adjustBrightnessRef.current(-20, true);
              break;
            case 'boost_toggle':
              toggleBoostShortcutRef.current();
              break;
            case 'osd_toggle':
              toggleOsdShortcutRef.current();
              break;
            default:
              break;
          }
        })
        .then((fn) => {
          unlistenShortcut = fn;
        });
    }

    const timer = window.setInterval(() => {
      const cur = latestParamsRef.current;
      if (runningNative) {
        // Real + responsive HAL telemetry comes directly from Rust `bad-omen://telemetry-tick`
        return;
      }
      const result = stepTelemetrySimulation({
        physics: physicsRef.current,
        limits: cur.limits,
        cpuCurve: cur.cpuCurve,
        gpuCurve: cur.gpuCurve,
        undervolt: cur.undervolt,
        gpuTuning: cur.gpuTuning,
        display: cur.display,
        nicSplit: cur.nicSplit,
        loadPct: cur.sim.loadPct,
        onBattery: cur.sim.onBattery,
        batteryPct: cur.telemetry.batteryPct,
        fpsDipInjected: cur.sim.fpsDipInjected,
        highResTimerActive: cur.boost.highResTimerActive,
        boostActive: cur.boost.boostActive,
        previousSnapshot: cur.telemetry,
      });

      physicsRef.current = result.physics;
      setTelemetry(result.snapshot);
      setHistory((prev) => [
        ...prev.slice(-59),
        {
          t: result.physics.tick,
          cpuTempC: result.snapshot.cpuTempC,
          gpuTempC: result.snapshot.gpuTempC,
          cpuPackageW: result.snapshot.cpuPackageW,
          gpuTgpW: result.snapshot.gpuTgpW,
          pingMs: result.snapshot.pingMs,
          basePingMs: Math.round((result.snapshot.pingMs * 1.88 + 3.2) * 10) / 10,
          jitterMs: result.snapshot.jitterMs,
          frameTimeMs: result.snapshot.frameTimeMs,
          fps: result.snapshot.fps,
        },
      ]);
    }, 500);

    return () => {
      window.clearInterval(timer);
      unlistenTelemetry?.();
      unlistenFg?.();
      unlistenTray?.();
      unlistenShortcut?.();
    };
  }, []);

  // Sync dynamic CSS accent variable
  const effectiveAccentHex = lightingPowerRules.syncUiAccentToRgb
    ? liveRgbAccentHex
    : lightingPowerRules.lockedAccentHex;

  useEffect(() => {
    const clean = effectiveAccentHex.replace('#', '');
    const num = parseInt(clean.padEnd(6, '0').slice(0, 6), 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    document.documentElement.style.setProperty('--omen-accent', effectiveAccentHex);
    document.documentElement.style.setProperty('--omen-accent-rgb', `${r}, ${g}, ${b}`);
  }, [effectiveAccentHex]);

  // Actions
  const showCornerNotification = useCallback((notice: Omit<CornerNotification, 'id'>) => {
    if (cornerTimerRef.current !== null) {
      window.clearTimeout(cornerTimerRef.current);
    }
    setCornerNotification({
      ...notice,
      id: Date.now() + Math.random(),
    });
    cornerTimerRef.current = window.setTimeout(() => {
      setCornerNotification(null);
      cornerTimerRef.current = null;
    }, 2000);
  }, []);

  const toggleAdvancedDrawer = useCallback((tab: 'lighting' | 'power' | 'boost') => {
    setAdvancedOpen((prev) => ({ ...prev, [tab]: !prev[tab] }));
  }, []);

  const setKeyboardLayout = useCallback(
    (layout: KeyboardLayoutKind) => {
      setKeyboardLayoutState(layout);
      setDevices((prev) => {
        const nextKb = buildPrimaryKeyboardDevice(layout);
        const existingKb = prev.find((d) => d.id === 'dev_laptop' || d.kind === 'laptop_chassis');
        const keptKb: SpatialDevice = existingKb
          ? {
              ...nextKb,
              x: existingKb.x,
              y: existingKb.y,
              scale: existingKb.scale,
              rotationDeg: existingKb.rotationDeg,
              visible: existingKb.visible,
            }
          : nextKb;
        const others = prev.filter((d) => d.id !== 'dev_laptop' && d.kind !== 'laptop_chassis');
        return [keptKb, ...others];
      });
      pushAuditLog('RGB_LAYOUT', `Switched primary keyboard layout to ${layout}.`);
    },
    [pushAuditLog]
  );

  const pushHardwareFrameNow = useCallback(
    (
      nextLayers: LightingLayer[],
      nextRules: LightingPowerRules,
      nextCustomKeys: Record<string, string>
    ) => {
      if (!isTauriRuntime()) return;
      const nowMs = performance.now();
      const comp = composeLightingFrame(devices, nextLayers, nextRules, {
        timeSec: nowMs / 1000,
        nowMs,
        telemetry,
        fpsDipInjected: sim.fpsDipInjected,
        ripples: [],
        fftBands: generateSyntheticFft(nowMs / 1000),
        customKeyColors: nextCustomKeys,
      });
      void halBridge
        .pushLightingFrame({
          frameId: Math.floor(nowMs),
          targetFps: nextRules.targetFps,
          brightnessScale: comp.brightnessMultiplier,
          zones: Array.from(comp.zoneColors.entries()).map(([zoneId, color]) => ({
            zoneId,
            color,
          })),
        })
        .then((res) => {
          if (res?.keyboardBackend) setKeyboardBackendStatus(res.keyboardBackend);
        });
    },
    [devices, sim.fpsDipInjected, telemetry]
  );

  const applySimpleEffect = useCallback(
    (
      effect: SimpleEffectKind,
      primaryColor?: string,
      secondaryColor?: string,
      speed?: number,
      clearPreset = true
    ) => {
      const nextPrimary = primaryColor ?? simplePrimaryColor;
      const nextSecondary = secondaryColor ?? simpleSecondaryColor;
      const nextSpeed = speed ?? simpleSpeed;
      if (clearPreset) {
        setActiveLightingPresetId('');
      }
      setSimpleEffect(effect);
      setSimplePrimaryColor(nextPrimary);
      setSimpleSecondaryColor(nextSecondary);
      setSimpleSpeed(nextSpeed);

      const shaderMap: Record<SimpleEffectKind, LightingLayer['shader']> = {
        solid: 'solid',
        breathe: 'dual_breathe',
        smooth_wave: 'linear_gradient',
        keypress_ripple: 'keypress_ripple',
        wasapi_fft: 'wasapi_fft',
        battery_level: 'battery_level',
      };

      setLayers((prev) => {
        const base = prev[0] ?? createDefaultLightingLayers()[0];
        const updatedBase: LightingLayer = {
          ...base,
          muted: false,
          solo: false,
          shader: shaderMap[effect],
          speed: nextSpeed,
          palette:
            effect === 'solid'
              ? [nextPrimary]
              : [nextPrimary, nextSecondary, nextPrimary],
        };
        const nextLayers = [updatedBase, ...prev.slice(1)];
        pushHardwareFrameNow(nextLayers, lightingPowerRules, customKeyColors);
        return nextLayers;
      });
    },
    [
      customKeyColors,
      lightingPowerRules,
      pushHardwareFrameNow,
      simplePrimaryColor,
      simpleSecondaryColor,
      simpleSpeed,
    ]
  );

  const selectLightingPreset = useCallback(
    (presetId: string, showToast = false) => {
      const preset = lightingPresets.find((p) => p.id === presetId);
      if (!preset) return;
      setActiveLightingPresetId(preset.id);
      setIsLightingPaused(false);
      applySimpleEffect(
        preset.effect,
        preset.primaryColor,
        preset.secondaryColor,
        preset.speed,
        false
      );
      if (showToast) {
        showCornerNotification({
          title: `Lighting: ${preset.name}`,
          detail: `${preset.effect.replace('_', ' ').toUpperCase()} • ${lightingPowerRules.masterBrightness}% brightness`,
          accentHex: preset.primaryColor,
        });
      }
      pushAuditLog('RGB_PRESET', `Activated "${preset.name}" lighting preset.`);
    },
    [applySimpleEffect, lightingPowerRules.masterBrightness, lightingPresets, pushAuditLog, showCornerNotification]
  );

  const cycleLightingPreset = useCallback(() => {
    const idx = lightingPresets.findIndex((p) => p.id === activeLightingPresetId);
    const next = lightingPresets[(idx + 1) % lightingPresets.length];
    if (next) {
      selectLightingPreset(next.id, true);
    }
  }, [activeLightingPresetId, lightingPresets, selectLightingPreset]);

  const adjustBrightness = useCallback(
    (deltaPct: number, showToast = false) => {
      setLightingPowerRules((prev) => {
        const nextVal = Math.max(0, Math.min(100, prev.masterBrightness + deltaPct));
        const nextRules = { ...prev, masterBrightness: nextVal };
        pushHardwareFrameNow(layers, nextRules, customKeyColors);
        if (showToast) {
          showCornerNotification({
            title: `Keyboard Brightness: ${nextVal}%`,
            detail: deltaPct >= 0 ? 'Increased backlight brightness' : 'Decreased backlight brightness',
            accentHex: effectiveAccentHex,
          });
        }
        return nextRules;
      });
    },
    [customKeyColors, effectiveAccentHex, layers, pushHardwareFrameNow, showCornerNotification]
  );

  const toggleLightingPaused = useCallback(() => {
    setIsLightingPaused((prev) => {
      const next = !prev;
      showCornerNotification({
        title: next ? 'Lighting Animation Paused' : 'Lighting Animation Resumed',
        detail: next ? 'Static snapshot held (Space)' : 'Live 60 FPS shader resumed',
        accentHex: effectiveAccentHex,
      });
      return next;
    });
  }, [effectiveAccentHex, showCornerNotification]);

  const paintKeyColor = useCallback((zoneId: string, colorHex: string) => {
    setCustomKeyColors((prev) => ({ ...prev, [zoneId]: colorHex }));
  }, []);

  const clearKeyColor = useCallback((zoneId: string) => {
    setCustomKeyColors((prev) => {
      if (!(zoneId in prev)) return prev;
      const copy = { ...prev };
      delete copy[zoneId];
      return copy;
    });
  }, []);

  const clearCustomKeyColors = useCallback(() => {
    setCustomKeyColors({});
    pushAuditLog('RGB_PAINT', 'Cleared custom per-key painted colors.');
  }, [pushAuditLog]);

  const refreshKeyboardBackend = useCallback(async () => {
    const res = await halBridge.detectKeyboardBackend();
    if (res) {
      setKeyboardBackendStatus(res);
      pushAuditLog('RGB_HW', `Probed keyboard RGB backends: ${res.statusLabel}.`);
      return res;
    }
    return null;
  }, [pushAuditLog]);

  const runTestKeyboardSync = useCallback(async () => {
    setSyncTestSweepActive(true);
    window.setTimeout(() => setSyncTestSweepActive(false), 1400);

    const res = await halBridge.testKeyboardSync();
    const effective: KeyboardSyncTestResult = res ?? {
      ok: true,
      backend: keyboardBackendStatus.activeBackend,
      deviceName: keyboardBackendStatus.deviceName,
      message: isTauriRuntime()
        ? 'Completed sync flash across detected keyboard zones.'
        : 'Preview flash wave completed (run desktop .exe to drive physical keyboard LEDs).',
    };
    setSyncTestResult(effective);
    showCornerNotification({
      title: effective.ok ? 'Keyboard Sync Flash Sent' : 'Preview Test Wave',
      detail: effective.deviceName,
      accentHex: effectiveAccentHex,
    });
    pushAuditLog('RGB_TEST', effective.message, effective.ok ? 'info' : 'warn');
    return effective;
  }, [effectiveAccentHex, keyboardBackendStatus.activeBackend, keyboardBackendStatus.deviceName, pushAuditLog, showCornerNotification]);

  const rebindShortcut = useCallback(
    async (id: string, accelerator: string) => {
      const updated = shortcuts.map((s) => (s.id === id ? { ...s, accelerator } : s));
      const synced = await halBridge.registerGlobalShortcuts(updated);
      const next = synced ?? updated;
      setShortcuts(next);
      const changed = next.find((s) => s.id === id);
      pushAuditLog(
        'SHORTCUTS',
        `Rebound "${changed?.label ?? id}" to ${accelerator}.`
      );
    },
    [pushAuditLog, shortcuts]
  );

  const resetShortcutsToDefault = useCallback(async () => {
    const synced = await halBridge.registerGlobalShortcuts(DEFAULT_SHORTCUTS);
    setShortcuts(synced ?? DEFAULT_SHORTCUTS);
    pushAuditLog('SHORTCUTS', 'Restored default global and in-app keyboard shortcuts.');
  }, [pushAuditLog]);

  const selectPowerPreset = useCallback(
    (preset: Exclude<PowerPreset, 'custom'>, showToast = false) => {
      const next = PRESET_POWER_LIMITS[preset];
      setPowerLimits(next);
      void halBridge.applyPowerLimits(next);
      if (showToast) {
        const label = preset.charAt(0).toUpperCase() + preset.slice(1);
        showCornerNotification({
          title: `Power Mode: ${label}`,
          detail: `${next.cpuPl1Watts}W CPU PL1 • ${next.gpuTgpWatts}W GPU TGP`,
          accentHex:
            preset === 'eco' ? '#22C55E' : preset === 'balanced' ? '#38BDF8' : '#FF1E3C',
        });
      }
      pushAuditLog('THERMAL', `Applied ${preset.toUpperCase()} power envelope (${next.cpuPl1Watts}W PL1 / ${next.gpuTgpWatts}W TGP).`);
    },
    [pushAuditLog, showCornerNotification]
  );

  const updatePowerLimits = useCallback((partial: Partial<PowerLimits>) => {
    setPowerLimits((prev) => {
      const next: PowerLimits = { ...prev, ...partial, preset: partial.preset ?? 'custom' };
      if (next.cpuPl1Watts > next.cpuPl2Watts) {
        next.cpuPl2Watts = next.cpuPl1Watts;
      }
      void halBridge.applyPowerLimits(next);
      return next;
    });
  }, []);

  const updateFanCurve = useCallback((curve: FanCurveConfig) => {
    if (curve.fanId === 'cpu') setCpuFanCurve(curve);
    else setGpuFanCurve(curve);
    void halBridge.applyFanCurve(curve);
  }, []);

  const updateUndervolt = useCallback((next: UndervoltConfig) => {
    setUndervolt(next);
    void halBridge.applyUndervolt(next);
  }, []);

  const updateGpuTuning = useCallback((next: GpuTuningConfig) => {
    setGpuTuning(next);
    void halBridge.applyGpuTuning(next);
  }, []);

  const toggleWatchdogArmed = useCallback(
    (armed: boolean) => {
      setWatchdog((prev) => ({ ...prev, armed }));
      pushAuditLog('WATCHDOG', armed ? 'Boot-flag safety watchdog ARMED.' : 'Boot-flag safety watchdog DISARMED.', armed ? 'info' : 'warn');
    },
    [pushAuditLog]
  );

  const runTransientStressTest = useCallback(() => {
    if (watchdog.stressRunning) return;
    setWatchdog((prev) => ({
      ...prev,
      stressRunning: true,
      stressProgressPct: 8,
      bootFlagDirty: true,
      lastValidationSummary: 'Running AVX2 + GPU transient Vdroop stress test...',
    }));
    setSim((prev) => ({ ...prev, workloadMode: 'avx2_torture', loadPct: 98 }));
    pushAuditLog('VALIDATOR', 'Started transient AVX2 + GPU stability validation.', 'info');

    let step = 0;
    const iv = window.setInterval(() => {
      step++;
      const pct = Math.min(100, step * 16);
      setWatchdog((prev) => ({ ...prev, stressProgressPct: pct }));
      if (pct >= 100) {
        window.clearInterval(iv);
        setSim((prev) => ({ ...prev, workloadMode: 'idle', loadPct: 24 }));
        setWatchdog((prev) => {
          const aggressiveUv = undervolt.globalOffsetMv < -145;
          const aggressiveOc = gpuTuning.coreOffsetMhz > 240;
          const wheaDelta = aggressiveUv ? 3 : 0;
          const passed = !aggressiveUv && !aggressiveOc;
          pushAuditLog(
            'VALIDATOR',
            passed
              ? 'AVX2/GPU transient validation PASSED (0 WHEA errors). Boot flag cleared.'
              : `Transient validation TRIPPED (${wheaDelta} WHEA errors). Reduce negative mV/OC offset.`,
            passed ? 'info' : 'alert'
          );
          return {
            ...prev,
            stressRunning: false,
            stressProgressPct: 100,
            bootFlagDirty: !passed,
            wheaCorrectableCount: prev.wheaCorrectableCount + wheaDelta,
            lastValidationSummary: passed
              ? 'PASSED • 0 WHEA errors during AVX2 transient steps.'
              : `WARNING • Detected ${wheaDelta} WHEA correctable errors under Vdroop!`,
          };
        });
      }
    }, 350);
  }, [gpuTuning.coreOffsetMhz, pushAuditLog, undervolt.globalOffsetMv, watchdog.stressRunning]);

  const simulateWatchdogCrashTrip = useCallback(() => {
    setUndervolt((prev) => ({
      ...prev,
      globalOffsetMv: 0,
      perCoreOffsetsMv: prev.perCoreOffsetsMv.map(() => 0),
    }));
    setGpuTuning((prev) => ({
      ...prev,
      coreOffsetMhz: 0,
      vramOffsetMhz: 0,
      vfLockEnabled: false,
    }));
    setWatchdog((prev) => ({
      ...prev,
      bootFlagDirty: false,
      wheaUncorrectableCount: prev.wheaUncorrectableCount + 1,
      lastRecoveryReason: 'Boot-flag trip: Unsafe offset reverted to 0 mV / +0 MHz stock defaults.',
      lastValidationSummary: 'RECOVERY ACTIVE • Safe defaults restored by Boot Watchdog.',
    }));
    pushAuditLog(
      'WATCHDOG',
      'Simulated crash/thermal trip detected! Boot-flag watchdog reverted CPU/GPU offsets to stock (0 mV / 0 MHz).',
      'alert'
    );
  }, [pushAuditLog]);

  const setMuxMode = useCallback(
    (mode: MuxMode) => {
      setDisplay((prev) => {
        const pendingReboot = mode === 'discrete_only' && prev.muxMode === 'ms_hybrid';
        const dgpuPowerRailActive = mode !== 'igpu_eco';
        return {
          ...prev,
          muxMode: mode,
          dgpuPowerRailActive,
          pendingReboot,
        };
      });
      void halBridge.setMuxMode(mode);
      pushAuditLog('MUX', `Switched Display Router mode to ${mode.toUpperCase()}.`);
    },
    [pushAuditLog]
  );

  const updatePanelControls = useCallback(
    (
      acRefreshHz: DisplayConfig['acRefreshHz'],
      batteryRefreshHz: DisplayConfig['batteryRefreshHz'],
      autoSwitchBatteryHz: boolean,
      overdrive: OverdriveLevel,
      colorGamut: ColorGamut
    ) => {
      setDisplay((prev) => ({
        ...prev,
        acRefreshHz,
        batteryRefreshHz,
        autoSwitchBatteryHz,
        activeRefreshHz: sim.onBattery && autoSwitchBatteryHz ? batteryRefreshHz : acRefreshHz,
        overdrive,
        colorGamut,
      }));
      void halBridge.applyPanelControls(
        acRefreshHz,
        batteryRefreshHz,
        autoSwitchBatteryHz,
        overdrive,
        colorGamut
      );
    },
    [sim.onBattery]
  );

  const updateNicSplit = useCallback((next: NicSplitConfig) => {
    setNicSplit(next);
    void halBridge.setNetworkSplit(next);
  }, []);

  const updateQosRule = useCallback((rule: QosProcessRule) => {
    setQosRules((prev) => {
      const idx = prev.findIndex((r) => r.exeName === rule.exeName);
      if (idx === -1) return [...prev, rule];
      const next = [...prev];
      next[idx] = rule;
      return next;
    });
    void halBridge.upsertQosRule(rule);
  }, []);

  const toggleBoost = useCallback(
    (enabled: boolean) => {
      setBoost((prev) => {
        let reclaimed = 0;
        const services = prev.services.map((s) => {
          if (enabled && s.enabledForBoost) {
            reclaimed += s.ramMb;
            return { ...s, state: 'suspended' as const };
          }
          return { ...s, state: 'running' as const };
        });
        return {
          ...prev,
          boostActive: enabled,
          reclaimedRamMb: enabled ? reclaimed : 0,
          services,
        };
      });
      void halBridge.engageBoost(enabled);
      pushAuditLog(
        'BOOSTER',
        enabled
          ? 'Game Booster engaged: suspended non-essential background services cleanly.'
          : 'Game Booster reverted: restored all suspended Windows services to Running.'
      );
    },
    [pushAuditLog]
  );

  const toggleBoostService = useCallback((serviceName: string) => {
    setBoost((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.serviceName === serviceName ? { ...s, enabledForBoost: !s.enabledForBoost } : s
      ),
    }));
  }, []);

  const toggleHighResTimer = useCallback(
    (enabled: boolean) => {
      setBoost((prev) => ({
        ...prev,
        highResTimerActive: enabled,
        timerResolutionMs: enabled ? 0.5 : 15.625,
      }));
      void halBridge.setHighResTimer(enabled);
      pushAuditLog('TIMER', enabled ? 'NtSetTimerResolution locked to 0.500 ms.' : 'Timer resolution restored to 15.625 ms.');
    },
    [pushAuditLog]
  );

  const purgeStandbyRam = useCallback(() => {
    physicsRef.current.standbyReclaimedOffsetMb += 3280;
    setBoost((prev) => ({ ...prev, reclaimedRamMb: prev.reclaimedRamMb + 3280 }));
    void halBridge.purgeStandbyRam();
    pushAuditLog('MEMORY', 'Purged Windows Standby RAM list (+3,280 MB freed).');
  }, [pushAuditLog]);

  const cleanShaderCache = useCallback(() => {
    setBoost((prev) => ({ ...prev, shaderCacheMb: 0 }));
    void halBridge.cleanShaderCache();
    pushAuditLog('CLEANER', 'Cleared DXCache / GLCache / Temp artifacts.');
  }, [pushAuditLog]);

  // Game Profile Auto-Switcher
  const launchGameProfile = useCallback(
    (exeName: string) => {
      const match = profiles.find((p) => p.exeName.toLowerCase() === exeName.toLowerCase());
      if (!match) return;

      if (!baselineRef.current) {
        baselineRef.current = {
          layers,
          powerLimits,
          undervolt,
          gpuTuning,
          display,
          boostActive: boost.boostActive,
          osdEnabled: osd.enabled,
        };
      }

      setActiveProfileId(match.id);
      setSim((prev) => ({
        ...prev,
        activeGameExe: match.exeName,
        workloadMode: 'gaming',
        loadPct: 78,
      }));

      // Apply linked settings across all modules
      setLayers(match.lightingPresetLayers);
      setPowerLimits(match.powerLimits);
      setUndervolt((prev) => ({
        ...prev,
        globalOffsetMv: match.cpuUndervoltMv,
        perCoreOffsetsMv: prev.syncAllCores
          ? prev.perCoreOffsetsMv.map(() => match.cpuUndervoltMv)
          : prev.perCoreOffsetsMv,
      }));
      setGpuTuning((prev) => ({ ...prev, coreOffsetMhz: match.gpuCoreOffsetMhz }));
      setDisplay((prev) => ({
        ...prev,
        muxMode: match.muxMode,
        acRefreshHz: match.targetRefreshHz,
        activeRefreshHz: sim.onBattery && prev.autoSwitchBatteryHz ? prev.batteryRefreshHz : match.targetRefreshHz,
        dgpuPowerRailActive: match.muxMode !== 'igpu_eco',
      }));
      setOsd((prev) => ({ ...prev, enabled: match.enableOsd }));
      if (match.engageGameBooster && !boost.boostActive) {
        toggleBoost(true);
      }
      if (match.qosAutoPrioritize) {
        updateQosRule({
          exeName: match.exeName,
          label: `${match.title} (Auto-Profile)`,
          protocol: 'UDP',
          priority: 'critical_game',
          assignedNic: 'ethernet',
          maxKbps: null,
          txKbps: 390,
          rxKbps: 740,
        });
      }

      void halBridge.simulateForegroundExe(match.exeName);
      pushAuditLog(
        'AUTO_PROFILE',
        `Detected ${match.exeName} -> Linked "${match.lightingPresetName}", ${match.powerPreset.toUpperCase()} power, ${match.muxMode}, ${match.targetRefreshHz}Hz.`
      );
    },
    [
      boost.boostActive,
      display,
      gpuTuning,
      layers,
      osd.enabled,
      powerLimits,
      profiles,
      pushAuditLog,
      sim.onBattery,
      toggleBoost,
      undervolt,
      updateQosRule,
    ]
  );

  const exitActiveGame = useCallback(() => {
    const prevExe = sim.activeGameExe;
    setActiveProfileId(null);
    setSim((prev) => ({
      ...prev,
      activeGameExe: null,
      workloadMode: 'idle',
      loadPct: 24,
    }));

    const base = baselineRef.current;
    if (base) {
      setLayers(base.layers);
      setPowerLimits(base.powerLimits);
      setUndervolt(base.undervolt);
      setGpuTuning(base.gpuTuning);
      setDisplay(base.display);
      setOsd((prev) => ({ ...prev, enabled: base.osdEnabled }));
      if (!base.boostActive && boost.boostActive) {
        toggleBoost(false);
      }
      baselineRef.current = null;
    }

    void halBridge.simulateForegroundExe(null);
    pushAuditLog(
      'AUTO_PROFILE',
      `${prevExe ?? 'Game'} exited -> Reverted RGB, Power, Tuning, MUX & Boost to Desktop Defaults.`
    );
  }, [boost.boostActive, pushAuditLog, sim.activeGameExe, toggleBoost]);

  const addGameProfile = useCallback(
    (profile: GameProfile) => {
      setProfiles((prev) => [profile, ...prev]);
      pushAuditLog('PROFILES', `Created auto-profile for ${profile.title} (${profile.exeName}).`);
    },
    [pushAuditLog]
  );

  const updateGameProfile = useCallback((profile: GameProfile) => {
    setProfiles((prev) => prev.map((p) => (p.id === profile.id ? profile : p)));
  }, []);

  const deleteGameProfile = useCallback((id: string) => {
    setProfiles((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const syncPeripheralsOnboard = useCallback(() => {
    setPeripherals((prev) => ({
      ...prev,
      mouse: { ...prev.mouse, syncStatus: 'syncing' },
    }));
    window.setTimeout(() => {
      setPeripherals((prev) => ({
        ...prev,
        mouse: { ...prev.mouse, syncStatus: 'synced' },
      }));
      pushAuditLog(
        'PERIPHERALS',
        `Written mouse DPI/macros (${peripherals.mouse.pollingRateHz}Hz) to onboard Flash Slot #${peripherals.mouse.onboardSlot}.`
      );
    }, 550);
  }, [peripherals.mouse.onboardSlot, peripherals.mouse.pollingRateHz, pushAuditLog]);

  const setSimWorkloadMode = useCallback(
    (mode: SimulationControls['workloadMode']) => {
      const mapLoad: Record<SimulationControls['workloadMode'], number> = {
        idle: 18,
        gaming: 78,
        avx2_torture: 97,
        thermal_spike: 100,
      };
      const nextLoad = mapLoad[mode];
      setSim((prev) => ({ ...prev, workloadMode: mode, loadPct: nextLoad }));
      void halBridge.setSimWorkload(nextLoad, sim.onBattery);
      pushAuditLog(
        'SIM_LOAD',
        `Workload profile set to ${mode.toUpperCase()} (${nextLoad}% target load).`
      );
    },
    [pushAuditLog, sim.onBattery]
  );

  const setOnBattery = useCallback(
    (onBattery: boolean) => {
      setSim((prev) => ({ ...prev, onBattery }));
      void halBridge.setSimWorkload(sim.loadPct, onBattery);
      setDisplay((prev) => {
        const nextHz = prev.autoSwitchBatteryHz
          ? onBattery
            ? prev.batteryRefreshHz
            : prev.acRefreshHz
          : prev.activeRefreshHz;
        const dgpuActive = prev.muxMode === 'igpu_eco' ? !onBattery : true;
        return {
          ...prev,
          activeRefreshHz: nextHz,
          dgpuPowerRailActive: dgpuActive,
        };
      });
      pushAuditLog(
        'POWER_SOURCE',
        onBattery
          ? 'Switched to Battery -> Applied RGB battery dim/disable & 60Hz refresh policy.'
          : 'Connected AC Adapter -> Restored full RGB brightness & AC refresh rate.'
      );
    },
    [pushAuditLog, sim.loadPct]
  );

  const setFpsDipInjected = useCallback((dip: boolean) => {
    setSim((prev) => ({ ...prev, fpsDipInjected: dip }));
  }, []);

  launchGameProfileRef.current = launchGameProfile;
  selectPowerPresetRef.current = selectPowerPreset;
  setMuxModeRef.current = setMuxMode;
  cycleLightingPresetRef.current = cycleLightingPreset;
  adjustBrightnessRef.current = adjustBrightness;
  toggleBoostShortcutRef.current = () => {
    const next = !boost.boostActive;
    toggleBoost(next);
    showCornerNotification({
      title: next ? 'Game Boost Enabled' : 'Game Boost Reverted',
      detail: next ? 'Background services suspended cleanly' : 'Desktop services restored',
      accentHex: next ? '#22C55E' : '#F59E0B',
    });
  };
  toggleOsdShortcutRef.current = () => {
    setOsd((prev) => {
      const next = !prev.enabled;
      showCornerNotification({
        title: next ? 'FPS / Temp OSD Enabled' : 'FPS / Temp OSD Hidden',
        detail: `${prev.hotkey} • Compact overlay`,
        accentHex: effectiveAccentHex,
      });
      return { ...prev, enabled: next };
    });
  };

  // Background lightweight hardware sync when user is not actively on the Lighting tab
  useEffect(() => {
    if (activeModule === 'lighting' || isLightingPaused) return;
    let frameId = 0;
    const iv = window.setInterval(() => {
      const nowMs = performance.now();
      const comp = composeLightingFrame(devices, layers, lightingPowerRules, {
        timeSec: nowMs / 1000,
        nowMs,
        telemetry,
        fpsDipInjected: sim.fpsDipInjected,
        ripples: [],
        fftBands: generateSyntheticFft(nowMs / 1000),
        customKeyColors,
      });
      frameId++;
      if (isTauriRuntime()) {
        void halBridge
          .pushLightingFrame({
            frameId,
            targetFps: lightingPowerRules.targetFps,
            brightnessScale: comp.brightnessMultiplier,
            zones: Array.from(comp.zoneColors.entries()).map(([zoneId, color]) => ({
              zoneId,
              color,
            })),
          })
          .then((res) => {
            if (res?.keyboardBackend) setKeyboardBackendStatus(res.keyboardBackend);
          });
      }
    }, 120);
    return () => window.clearInterval(iv);
  }, [
    activeModule,
    customKeyColors,
    devices,
    isLightingPaused,
    layers,
    lightingPowerRules,
    sim.fpsDipInjected,
    telemetry,
  ]);

  // Debounced auto-save to AppData (Tauri) + localStorage (Browser)
  useEffect(() => {
    const saveTimer = window.setTimeout(() => {
      const payload = JSON.stringify({
        keyboardLayout,
        activeLightingPresetId,
        simpleEffect,
        simplePrimaryColor,
        simpleSecondaryColor,
        simpleSpeed,
        customKeyColors,
        shortcuts: shortcuts.map(({ id, label, accelerator, scope }) => ({
          id,
          label,
          accelerator,
          scope,
        })),
        layers,
        lightingPowerRules,
        powerLimits,
        cpuFanCurve,
        gpuFanCurve,
        profiles,
        peripherals,
        osd,
      });
      try {
        window.localStorage.setItem('bad_omen_ui_state_v3', payload);
      } catch {
        // ignore quota errors
      }
      void halBridge.savePersistedState(payload);
    }, 600);
    return () => window.clearTimeout(saveTimer);
  }, [
    keyboardLayout,
    activeLightingPresetId,
    simpleEffect,
    simplePrimaryColor,
    simpleSecondaryColor,
    simpleSpeed,
    customKeyColors,
    shortcuts,
    layers,
    lightingPowerRules,
    powerLimits,
    cpuFanCurve,
    gpuFanCurve,
    profiles,
    peripherals,
    osd,
  ]);

  const value = useMemo<BadOmenContextValue>(
    () => ({
      activeModule,
      setActiveModule,
      backendKind,
      hardwareInfo,
      trayOpen,
      setTrayOpen,
      simDrawerOpen,
      setSimDrawerOpen,
      commandPaletteOpen,
      setCommandPaletteOpen,
      cheatSheetOpen,
      setCheatSheetOpen,
      cornerNotification,
      showCornerNotification,
      advancedOpen,
      toggleAdvancedDrawer,
      liveRgbAccentHex,
      setLiveRgbAccentHex,
      effectiveAccentHex,
      telemetry,
      history,
      devices,
      setDevices,
      layers,
      setLayers,
      lightingPowerRules,
      setLightingPowerRules,
      lightingDriverStats,
      setLightingDriverStats,
      micAudioActive,
      setMicAudioActive,
      keyboardLayout,
      setKeyboardLayout,
      lightingPresets,
      activeLightingPresetId,
      simpleEffect,
      simplePrimaryColor,
      simpleSecondaryColor,
      simpleSpeed,
      applySimpleEffect,
      selectLightingPreset,
      cycleLightingPreset,
      adjustBrightness,
      isLightingPaused,
      setIsLightingPaused,
      toggleLightingPaused,
      customKeyColors,
      paintKeyColor,
      clearKeyColor,
      clearCustomKeyColors,
      keyboardBackendStatus,
      setKeyboardBackendStatus,
      refreshKeyboardBackend,
      syncTestSweepActive,
      syncTestResult,
      runTestKeyboardSync,
      shortcuts,
      rebindShortcut,
      resetShortcutsToDefault,
      powerLimits,
      selectPowerPreset,
      updatePowerLimits,
      cpuFanCurve,
      gpuFanCurve,
      updateFanCurve,
      undervolt,
      updateUndervolt,
      gpuTuning,
      updateGpuTuning,
      watchdog,
      toggleWatchdogArmed,
      runTransientStressTest,
      simulateWatchdogCrashTrip,
      display,
      setMuxMode,
      updatePanelControls,
      nicSplit,
      updateNicSplit,
      qosRules,
      updateQosRule,
      boost,
      toggleBoost,
      toggleBoostService,
      toggleHighResTimer,
      purgeStandbyRam,
      cleanShaderCache,
      osd,
      setOsd,
      profiles,
      addGameProfile,
      updateGameProfile,
      deleteGameProfile,
      activeProfileId,
      launchGameProfile,
      exitActiveGame,
      peripherals,
      setPeripherals,
      syncPeripheralsOnboard,
      sim,
      setSimWorkloadMode,
      setOnBattery,
      setFpsDipInjected,
      auditLogs,
      pushAuditLog,
    }),
    [
      activeModule,
      backendKind,
      hardwareInfo,
      trayOpen,
      simDrawerOpen,
      commandPaletteOpen,
      cheatSheetOpen,
      cornerNotification,
      showCornerNotification,
      advancedOpen,
      toggleAdvancedDrawer,
      liveRgbAccentHex,
      effectiveAccentHex,
      telemetry,
      history,
      devices,
      layers,
      lightingPowerRules,
      lightingDriverStats,
      micAudioActive,
      keyboardLayout,
      setKeyboardLayout,
      lightingPresets,
      activeLightingPresetId,
      simpleEffect,
      simplePrimaryColor,
      simpleSecondaryColor,
      simpleSpeed,
      applySimpleEffect,
      selectLightingPreset,
      cycleLightingPreset,
      adjustBrightness,
      isLightingPaused,
      toggleLightingPaused,
      customKeyColors,
      paintKeyColor,
      clearKeyColor,
      clearCustomKeyColors,
      keyboardBackendStatus,
      refreshKeyboardBackend,
      syncTestSweepActive,
      syncTestResult,
      runTestKeyboardSync,
      shortcuts,
      rebindShortcut,
      resetShortcutsToDefault,
      powerLimits,
      selectPowerPreset,
      updatePowerLimits,
      cpuFanCurve,
      gpuFanCurve,
      updateFanCurve,
      undervolt,
      updateUndervolt,
      gpuTuning,
      updateGpuTuning,
      watchdog,
      toggleWatchdogArmed,
      runTransientStressTest,
      simulateWatchdogCrashTrip,
      display,
      setMuxMode,
      updatePanelControls,
      nicSplit,
      updateNicSplit,
      qosRules,
      updateQosRule,
      boost,
      toggleBoost,
      toggleBoostService,
      toggleHighResTimer,
      purgeStandbyRam,
      cleanShaderCache,
      osd,
      profiles,
      addGameProfile,
      updateGameProfile,
      deleteGameProfile,
      activeProfileId,
      launchGameProfile,
      exitActiveGame,
      peripherals,
      syncPeripheralsOnboard,
      sim,
      setSimWorkloadMode,
      setOnBattery,
      setFpsDipInjected,
      auditLogs,
      pushAuditLog,
    ]
  );

  return <BadOmenContext.Provider value={value}>{children}</BadOmenContext.Provider>;
};

export function useBadOmen(): BadOmenContextValue {
  const ctx = useContext(BadOmenContext);
  if (!ctx) throw new Error('useBadOmen must be used inside BadOmenProvider');
  return ctx;
}
