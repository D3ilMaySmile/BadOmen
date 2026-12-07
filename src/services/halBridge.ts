import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type {
  ColorGamut,
  DisplayConfig,
  FanCurveConfig,
  GpuTuningConfig,
  HalBackendKind,
  KeyboardBackendStatus,
  KeyboardSyncTestResult,
  NicSplitConfig,
  OverdriveLevel,
  PowerLimits,
  QosProcessRule,
  ShortcutBinding,
  SystemHardwareInfo,
  TelemetrySnapshot,
  UndervoltConfig,
} from '../types/hal';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function tryInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<T>(cmd, args);
  } catch {
    return null;
  }
}

export interface TelemetryEventPayload {
  backend: HalBackendKind;
  snapshot: TelemetrySnapshot;
}

export interface ForegroundEventPayload {
  process: {
    pid: number;
    exeName: string;
    windowTitle: string;
    matchedProfileId: string | null;
    timestampMs: number;
  } | null;
}

export interface TrayQuickActionPayload {
  action: string;
  value: string;
}

export interface GlobalShortcutPayload {
  id: string;
  accelerator: string;
}

export const halBridge = {
  async getBackendKind(): Promise<HalBackendKind> {
    const res = await tryInvoke<HalBackendKind>('get_backend_kind');
    return res ?? 'mock';
  },
  async getSystemHardwareInfo(): Promise<SystemHardwareInfo | null> {
    return tryInvoke<SystemHardwareInfo>('get_system_hardware_info');
  },
  async loadPersistedState(): Promise<string | null> {
    return tryInvoke<string | null>('load_persisted_state');
  },
  async savePersistedState(jsonPayload: string): Promise<void> {
    await tryInvoke('save_persisted_state', { jsonPayload });
  },
  async applyPowerLimits(limits: PowerLimits): Promise<void> {
    await tryInvoke('apply_power_limits', { limits });
  },
  async applyFanCurve(curve: FanCurveConfig): Promise<void> {
    await tryInvoke('apply_fan_curve', { curve });
  },
  async applyUndervolt(config: UndervoltConfig): Promise<void> {
    await tryInvoke('apply_undervolt', { config });
  },
  async applyGpuTuning(config: GpuTuningConfig): Promise<void> {
    await tryInvoke('apply_gpu_tuning', { config });
  },
  async setMuxMode(mode: DisplayConfig['muxMode']): Promise<void> {
    await tryInvoke('set_mux_mode', { mode });
  },
  async applyPanelControls(
    acRefreshHz: number,
    batteryRefreshHz: number,
    autoSwitchBatteryHz: boolean,
    overdrive: OverdriveLevel,
    colorGamut: ColorGamut
  ): Promise<DisplayConfig | null> {
    return tryInvoke<DisplayConfig>('apply_panel_controls', {
      acRefreshHz,
      batteryRefreshHz,
      autoSwitchBatteryHz,
      overdrive,
      colorGamut,
    });
  },
  async setNetworkSplit(config: NicSplitConfig): Promise<void> {
    await tryInvoke('set_network_split', { config });
  },
  async upsertQosRule(rule: QosProcessRule): Promise<void> {
    await tryInvoke('upsert_qos_rule', { rule });
  },
  async engageBoost(enabled: boolean): Promise<void> {
    await tryInvoke('engage_boost', { enabled });
  },
  async setHighResTimer(enabled: boolean): Promise<void> {
    await tryInvoke('set_high_res_timer', { enabled });
  },
  async purgeStandbyRam(): Promise<void> {
    await tryInvoke('purge_standby_ram');
  },
  async cleanShaderCache(): Promise<void> {
    await tryInvoke('clean_shader_cache');
  },
  async simulateForegroundExe(exeName: string | null): Promise<void> {
    await tryInvoke('simulate_foreground_exe', { exeName });
  },
  async setSimWorkload(loadPct: number, onBattery: boolean): Promise<void> {
    await tryInvoke('set_sim_workload', { loadPct, onBattery });
  },
  async detectKeyboardBackend(): Promise<KeyboardBackendStatus | null> {
    return tryInvoke<KeyboardBackendStatus>('detect_keyboard_backend');
  },
  async getKeyboardBackendStatus(): Promise<KeyboardBackendStatus | null> {
    return tryInvoke<KeyboardBackendStatus>('get_keyboard_backend_status');
  },
  async testKeyboardSync(): Promise<KeyboardSyncTestResult | null> {
    return tryInvoke<KeyboardSyncTestResult>('test_keyboard_sync');
  },
  async registerGlobalShortcuts(bindings: ShortcutBinding[]): Promise<ShortcutBinding[] | null> {
    const payload = bindings
      .filter((b) => b.scope === 'global')
      .map((b) => ({
        id: b.id,
        label: b.label,
        accelerator: b.accelerator,
        registered: b.registered ?? false,
      }));
    const res = await tryInvoke<
      Array<{ id: string; label: string; accelerator: string; registered: boolean }>
    >('register_global_shortcuts', { bindings: payload });
    if (!res) return null;
    const statusMap = new Map(res.map((r) => [r.id, r]));
    return bindings.map((b) => {
      const m = statusMap.get(b.id);
      return m ? { ...b, accelerator: m.accelerator, registered: m.registered } : b;
    });
  },
  async pushLightingFrame(frame: {
    frameId: number;
    targetFps: number;
    brightnessScale: number;
    zones: Array<{ zoneId: string; color: { r: number; g: number; b: number } }>;
  }): Promise<{ keyboardBackend?: KeyboardBackendStatus } | null> {
    return tryInvoke<{ keyboardBackend?: KeyboardBackendStatus }>('push_lighting_frame', {
      frame,
    });
  },
  async onTelemetryTick(
    cb: (payload: TelemetryEventPayload) => void
  ): Promise<UnlistenFn | null> {
    if (!isTauriRuntime()) return null;
    return listen<TelemetryEventPayload>('bad-omen://telemetry-tick', (e) => cb(e.payload));
  },
  async onForegroundChanged(
    cb: (payload: ForegroundEventPayload) => void
  ): Promise<UnlistenFn | null> {
    if (!isTauriRuntime()) return null;
    return listen<ForegroundEventPayload>('bad-omen://foreground-changed', (e) => cb(e.payload));
  },
  async onTrayQuickAction(
    cb: (payload: TrayQuickActionPayload) => void
  ): Promise<UnlistenFn | null> {
    if (!isTauriRuntime()) return null;
    return listen<TrayQuickActionPayload>('bad-omen://tray-quick-action', (e) => cb(e.payload));
  },
  async onGlobalShortcut(
    cb: (payload: GlobalShortcutPayload) => void
  ): Promise<UnlistenFn | null> {
    if (!isTauriRuntime()) return null;
    return listen<GlobalShortcutPayload>('bad-omen://global-shortcut', (e) => cb(e.payload));
  },
};
