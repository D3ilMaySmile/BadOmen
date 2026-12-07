import React from 'react';
import { Flame, Sparkles, Sun, X, Zap } from 'lucide-react';
import type { PowerPreset } from '../types/hal';
import { useBadOmen } from '../state/useBadOmenStore';

export const TrayFlyout: React.FC = () => {
  const {
    trayOpen,
    setTrayOpen,
    lightingPresets,
    activeLightingPresetId,
    selectLightingPreset,
    lightingPowerRules,
    setLightingPowerRules,
    powerLimits,
    selectPowerPreset,
    telemetry,
    effectiveAccentHex,
  } = useBadOmen();

  if (!trayOpen) return null;

  return (
    <div
      className="fixed top-16 right-4 z-50 w-[300px] rounded-2xl border border-white/[0.1] bg-[#161920]/95 backdrop-blur-md shadow-2xl p-4 space-y-4 text-xs"
      role="dialog"
      aria-label="Tray Quick Switcher"
    >
      <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4" style={{ color: effectiveAccentHex }} />
          <span className="font-semibold text-zinc-100 text-xs">Quick Switcher</span>
        </div>
        <button
          onClick={() => setTrayOpen(false)}
          className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-white/[0.05] cursor-pointer"
          aria-label="Close tray popover"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Lighting Preset */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" style={{ color: effectiveAccentHex }} />
            Lighting Preset
          </span>
          <span className="text-[10px] text-zinc-500">Ctrl+Alt+L</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {lightingPresets.slice(0, 4).map((preset) => {
            const active = activeLightingPresetId === preset.id;
            return (
              <button
                key={preset.id}
                onClick={() => selectLightingPreset(preset.id, false)}
                className={`px-2.5 py-2 rounded-lg border text-left text-[11px] truncate transition-colors cursor-pointer ${
                  active
                    ? 'bg-red-500/15 border-red-500/50 text-white font-medium'
                    : 'bg-[#0E1014] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span
                  className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle"
                  style={{ backgroundColor: preset.primaryColor }}
                />
                {preset.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Brightness Slider */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5">
            <Sun className="w-3.5 h-3.5" style={{ color: effectiveAccentHex }} />
            Brightness
          </span>
          <span className="font-mono-tabular text-zinc-200 font-medium">
            {lightingPowerRules.masterBrightness}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={lightingPowerRules.masterBrightness}
          onChange={(e) =>
            setLightingPowerRules((prev) => ({
              ...prev,
              masterBrightness: Number(e.target.value),
            }))
          }
          className="w-full cursor-pointer"
        />
      </div>

      {/* Performance Mode */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5" style={{ color: effectiveAccentHex }} />
            Performance Mode
          </span>
          <span className="font-mono-tabular text-zinc-300">
            {telemetry.cpuTempC.toFixed(0)}°C • {telemetry.cpuFanRpm} RPM
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(['eco', 'balanced', 'performance'] as Array<Exclude<PowerPreset, 'custom'>>).map(
            (mode) => {
              const active = powerLimits.preset === mode;
              return (
                <button
                  key={mode}
                  onClick={() => selectPowerPreset(mode, false)}
                  className={`py-2 rounded-lg border text-[11px] capitalize font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-red-500/15 border-red-500/60 text-white'
                      : 'bg-[#0E1014] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {mode === 'performance' ? 'Perf' : mode}
                </button>
              );
            }
          )}
        </div>
      </div>

      <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-500 font-mono-tabular">
        <span>{telemetry.onBattery ? 'On Battery' : 'AC Connected'}</span>
        <span>{telemetry.appRamMb.toFixed(1)} MB RAM</span>
      </div>
    </div>
  );
};
