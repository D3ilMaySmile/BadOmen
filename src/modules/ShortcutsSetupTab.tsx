import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Keyboard,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useBadOmen } from '../state/useBadOmenStore';

function formatCapturedAccelerator(e: React.KeyboardEvent): string | null {
  if (
    e.key === 'Control' ||
    e.key === 'Shift' ||
    e.key === 'Alt' ||
    e.key === 'Meta'
  ) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let keyPart = '';
  if (e.key === 'ArrowUp') keyPart = 'Up';
  else if (e.key === 'ArrowDown') keyPart = 'Down';
  else if (e.key === 'ArrowLeft') keyPart = 'Left';
  else if (e.key === 'ArrowRight') keyPart = 'Right';
  else if (e.key === ' ') keyPart = 'Space';
  else if (e.key.length === 1) keyPart = e.key.toUpperCase();
  else keyPart = e.key;

  if (!keyPart) return null;
  parts.push(keyPart);
  return parts.join('+');
}

export const ShortcutsSetupTab: React.FC = () => {
  const {
    shortcuts,
    rebindShortcut,
    resetShortcutsToDefault,
    keyboardBackendStatus,
    refreshKeyboardBackend,
    runTestKeyboardSync,
    hardwareInfo,
    backendKind,
    sim,
    setOnBattery,
    setSimWorkloadMode,
    effectiveAccentHex,
  } = useBadOmen();

  const [listeningId, setListeningId] = useState<string | null>(null);
  const [rescanning, setRescanning] = useState(false);

  const globalHotkeys = shortcuts.filter((s) => s.scope === 'global');
  const inAppHotkeys = shortcuts.filter((s) => s.scope === 'in_app');

  const handleCaptureKeyDown = (id: string, e: React.KeyboardEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      setListeningId(null);
      return;
    }

    const accel = formatCapturedAccelerator(e);
    if (!accel) return;

    setListeningId(null);
    void rebindShortcut(id, accel);
  };

  const handleRescan = async () => {
    setRescanning(true);
    await refreshKeyboardBackend();
    setRescanning(false);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-white tracking-tight">
            Shortcuts & Hardware Setup
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Click any global hotkey to rebind it, or inspect detected keyboard & laptop hardware.
          </p>
        </div>

        <button
          onClick={() => void resetShortcutsToDefault()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#161920] border border-white/[0.08] text-xs text-zinc-300 hover:text-white cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Default Hotkeys
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Global Click-to-Rebind Hotkeys */}
        <div className="lg:col-span-7 calm-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Keyboard className="w-4 h-4" style={{ color: effectiveAccentHex }} />
              <h2 className="text-sm font-semibold text-white">
                Global System Hotkeys (Work In-Game)
              </h2>
            </div>
            <span className="text-[11px] text-zinc-500">Click shortcut pill to rebind</span>
          </div>

          <div className="space-y-2">
            {globalHotkeys.map((binding) => {
              const isListening = listeningId === binding.id;
              return (
                <div
                  key={binding.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#0E1014] border border-white/[0.07]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-zinc-100">
                        {binding.label}
                      </span>
                      {binding.registered ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" /> Active OS Hook
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
                          Desktop Only / Standby
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {binding.description}
                    </div>
                  </div>

                  <button
                    onClick={() => setListeningId(isListening ? null : binding.id)}
                    onKeyDown={(e) => {
                      if (isListening) handleCaptureKeyDown(binding.id, e);
                    }}
                    onBlur={() => {
                      if (isListening) setListeningId(null);
                    }}
                    className={`shrink-0 px-3 py-1.5 rounded-lg border font-mono-tabular text-xs transition-all cursor-pointer ${
                      isListening
                        ? 'bg-red-500/20 border-red-500 text-white animate-pulse'
                        : 'bg-[#161920] border-white/[0.1] text-zinc-200 hover:border-red-500/50'
                    }`}
                  >
                    {isListening ? 'Press keys...' : binding.accelerator}
                  </button>
                </div>
              );
            })}
          </div>

          {/* In-App Shortcuts Summary */}
          <div className="pt-3 border-t border-white/[0.07] space-y-2">
            <div className="text-xs font-semibold text-zinc-300">
              In-App Keyboard Navigation (Built-In)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {inAppHotkeys.map((binding) => (
                <div
                  key={binding.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0E1014] border border-white/[0.06]"
                >
                  <span className="text-[11px] text-zinc-400 truncate mr-2">
                    {binding.label}
                  </span>
                  <kbd className="text-[11px] font-mono-tabular px-2 py-0.5 rounded bg-[#161920] border border-white/[0.08] text-zinc-300">
                    {binding.accelerator}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Universal Hardware Detection & Diagnostics */}
        <div className="lg:col-span-5 space-y-5">
          {/* Keyboard Lighting Hardware Detector */}
          <div className="calm-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" style={{ color: effectiveAccentHex }} />
                <h2 className="text-sm font-semibold text-white">Keyboard RGB Detection</h2>
              </div>
              <button
                onClick={() => void handleRescan()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0E1014] border border-white/[0.08] text-xs text-zinc-300 hover:text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rescanning ? 'animate-spin' : ''}`} />
                Re-scan
              </button>
            </div>

            <div
              className={`p-3.5 rounded-xl border space-y-1.5 ${
                keyboardBackendStatus.connected
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-amber-500/10 border-amber-500/30'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                {keyboardBackendStatus.connected ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span>{keyboardBackendStatus.statusLabel}</span>
              </div>
              <p className="text-[11px] text-zinc-300 leading-relaxed">
                {keyboardBackendStatus.hint}
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="text-zinc-400 font-medium">Backend Fallback Order:</div>
              {[
                { name: '1. Windows 11 Dynamic Lighting (LampArray)', key: 'windows_lamp_array' },
                { name: '2. HP OMEN WMI & USB HID', key: 'hp_omen_wmi_hid' },
                { name: '3. OpenRGB SDK (:6742) & QMK/VIA HID', key: 'open_rgb_sdk' },
                { name: '4. Safe Preview Fallback', key: 'preview_fallback' },
              ].map((row) => {
                const isActive =
                  keyboardBackendStatus.activeBackend === row.key ||
                  (row.key === 'open_rgb_sdk' &&
                    keyboardBackendStatus.activeBackend === 'qmk_via_hid');
                return (
                  <div
                    key={row.key}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border ${
                      isActive
                        ? 'bg-[#1D212B] border-red-500/45 text-white'
                        : 'bg-[#0E1014] border-white/[0.06] text-zinc-400'
                    }`}
                  >
                    <span className="text-[11px]">{row.name}</span>
                    {isActive && (
                      <span className="text-[10px] font-mono-tabular text-red-300">ACTIVE</span>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              onClick={() => void runTestKeyboardSync()}
              className="w-full py-2.5 rounded-xl border border-white/[0.1] bg-[#0E1014] hover:border-red-500/50 text-xs font-medium text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" style={{ color: effectiveAccentHex }} />
              Test Keyboard Sync Flash
            </button>
          </div>

          {/* System Hardware & Sandbox Controls */}
          <div className="calm-card p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-zinc-400" />
              <h2 className="text-sm font-semibold text-white">Detected Laptop Hardware</h2>
            </div>

            <div className="space-y-2 text-xs font-mono-tabular bg-[#0E1014] p-3.5 rounded-xl border border-white/[0.06]">
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">System</span>
                <span className="text-zinc-200 text-right">
                  {hardwareInfo
                    ? `${hardwareInfo.manufacturer} ${hardwareInfo.model}`
                    : 'HyperX OMEN 15-gb0xxx'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">CPU</span>
                <span className="text-zinc-200 text-right">
                  {hardwareInfo?.cpuName ?? 'AMD Ryzen 7 260'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">GPU</span>
                <span className="text-zinc-200 text-right">
                  {hardwareInfo?.gpuName ?? 'RTX 5050 Laptop (8 GB)'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Display</span>
                <span className="text-zinc-200 text-right">
                  {hardwareInfo?.panelResolution ?? '2560x1600 @ 180Hz'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">HAL Mode</span>
                <span className="text-zinc-200 text-right uppercase">{backendKind}</span>
              </div>
            </div>

            {/* Quick Simulation Toggle for testing without thermal load */}
            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <button
                onClick={() => setOnBattery(!sim.onBattery)}
                className="flex-1 py-2 rounded-lg bg-[#0E1014] border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
              >
                {sim.onBattery ? 'Switch Sim to AC' : 'Simulate Battery'}
              </button>
              <button
                onClick={() =>
                  setSimWorkloadMode(sim.workloadMode === 'idle' ? 'gaming' : 'idle')
                }
                className="flex-1 py-2 rounded-lg bg-[#0E1014] border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
              >
                {sim.workloadMode === 'idle' ? 'Simulate Game Load' : 'Reset Load to Idle'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
