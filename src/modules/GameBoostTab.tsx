import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  Gamepad2,
  MemoryStick,
  Monitor,
  Sliders,
  Sparkles,
  Timer,
  Zap,
} from 'lucide-react';
import type { MuxMode } from '../types/hal';
import { useBadOmen } from '../state/useBadOmenStore';
import { NetworkBoost } from './NetworkBoost';
import { OsdOverlay } from './OsdOverlay';
import { GameProfiles } from './GameProfiles';
import { PeripheralsStudio } from './PeripheralsStudio';

const MUX_CHOICES: Array<{ id: MuxMode; label: string; desc: string }> = [
  {
    id: 'advanced_optimus',
    label: 'NVIDIA Advanced Optimus',
    desc: 'Automatic GPU switching with zero reboot',
  },
  {
    id: 'discrete_only',
    label: 'Discrete GPU Only',
    desc: 'Direct RTX 5050 path for peak frame rates',
  },
  {
    id: 'ms_hybrid',
    label: 'MSHybrid (Optimus)',
    desc: 'Balanced hybrid routing',
  },
  {
    id: 'igpu_eco',
    label: 'iGPU Eco Mode',
    desc: 'Powers down discrete GPU on battery',
  },
];

export const GameBoostTab: React.FC = () => {
  const {
    boost,
    toggleBoost,
    purgeStandbyRam,
    display,
    setMuxMode,
    updatePanelControls,
    osd,
    setOsd,
    profiles,
    activeProfileId,
    launchGameProfile,
    exitActiveGame,
    telemetry,
    advancedOpen,
    toggleAdvancedDrawer,
    effectiveAccentHex,
  } = useBadOmen();

  const [advSection, setAdvSection] = useState<'network' | 'osd' | 'profiles' | 'peripherals'>(
    'network'
  );

  const toggleRefreshRate = (hz: 60 | 180) => {
    updatePanelControls(
      hz,
      display.batteryRefreshHz,
      display.autoSwitchBatteryHz,
      display.overdrive,
      display.colorGamut
    );
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-white tracking-tight">Game Boost</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Free RAM cleanly, route display GPU graphics, and toggle your lightweight FPS overlay.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono-tabular px-3 py-1.5 rounded-xl bg-[#161920] border border-white/[0.08] text-zinc-300">
          <span>2560 × 1600</span>
          <span className="text-zinc-600">•</span>
          <span>{display.activeRefreshHz}Hz</span>
        </div>
      </div>

      {/* Top 3 Primary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: 1-Click Boost & RAM Cleaner */}
        <div className="calm-card p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-[#0E1014] border border-white/[0.06]">
                <Zap className="w-5 h-5" style={{ color: effectiveAccentHex }} />
              </div>
              <kbd className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-[#0E1014] border border-white/[0.07] text-zinc-400">
                Ctrl+Alt+B
              </kbd>
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">1-Click Game Boost</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Safely pauses non-essential background updaters while gaming and restores them when done.
              </p>
            </div>
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0E1014] border border-white/[0.06] text-xs font-mono-tabular">
              <span className="text-zinc-400 flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5 text-zinc-400" /> Timer Resolution
              </span>
              <span className="text-zinc-200">{boost.timerResolutionMs} ms</span>
            </div>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => toggleBoost(!boost.boostActive)}
              className={`w-full py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                boost.boostActive
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
                  : 'bg-[#1D212B] border-red-500/50 text-white hover:bg-red-500/20'
              }`}
            >
              {boost.boostActive
                ? `Boost Active (+${boost.reclaimedRamMb} MB Freed) — Click to Revert`
                : 'Engage Game Boost'}
            </button>

            <button
              onClick={purgeStandbyRam}
              className="w-full py-2 rounded-xl bg-[#0E1014] border border-white/[0.08] text-xs text-zinc-300 hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MemoryStick className="w-3.5 h-3.5 text-zinc-400" />
              Purge Standby RAM ({(telemetry.ramStandbyMb / 1024).toFixed(1)} GB Cached)
            </button>
          </div>
        </div>

        {/* Card 2: MUX Display Switch & Refresh Rate */}
        <div className="calm-card p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-[#0E1014] border border-white/[0.06]">
                <Monitor className="w-5 h-5 text-sky-400" />
              </div>
              <div className="flex gap-1">
                {([60, 180] as const).map((hz) => (
                  <button
                    key={hz}
                    onClick={() => toggleRefreshRate(hz)}
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-mono-tabular cursor-pointer ${
                      display.activeRefreshHz === hz
                        ? 'bg-red-500/15 border-red-500/50 text-white'
                        : 'bg-[#0E1014] border-white/[0.08] text-zinc-400'
                    }`}
                  >
                    {hz}Hz
                  </button>
                ))}
              </div>
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Graphics & MUX Toggle</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Choose how your RTX GPU drives the 2.5K display panel.
              </p>
            </div>

            <div className="space-y-1.5">
              {MUX_CHOICES.map((m) => {
                const active = display.muxMode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setMuxMode(m.id)}
                    className={`w-full px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1D212B] border-red-500/50 text-white'
                        : 'bg-[#0E1014] border-white/[0.06] text-zinc-300 hover:border-white/[0.15]'
                    }`}
                  >
                    <div className="text-xs font-medium">{m.label}</div>
                    <div className="text-[10px] text-zinc-500">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Card 3: Minimal OSD Overlay & Game Auto-Profiles */}
        <div className="calm-card p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-[#0E1014] border border-white/[0.06]">
                <Eye className="w-5 h-5 text-purple-400" />
              </div>
              <kbd className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-[#0E1014] border border-white/[0.07] text-zinc-400">
                Ctrl+Alt+O
              </kbd>
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Minimal FPS & Temp OSD</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Zero-bloat corner readout for live FPS, CPU & GPU temperatures.
              </p>
            </div>

            <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#0E1014] border border-white/[0.07] text-xs cursor-pointer">
              <span className="font-medium text-zinc-200">
                {osd.enabled ? 'OSD Overlay Active' : 'OSD Overlay Hidden'}
              </span>
              <input
                type="checkbox"
                checked={osd.enabled}
                onChange={(e) => setOsd((prev) => ({ ...prev, enabled: e.target.checked }))}
              />
            </label>

            <div className="space-y-1">
              <div className="flex justify-between text-xs text-zinc-400">
                <span>Overlay Opacity</span>
                <span className="font-mono-tabular text-zinc-200">{osd.opacityPct}%</span>
              </div>
              <input
                type="range"
                min={35}
                max={100}
                value={osd.opacityPct}
                onChange={(e) =>
                  setOsd((prev) => ({ ...prev, opacityPct: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="flex items-center gap-1.5">
                <Gamepad2 className="w-3.5 h-3.5" /> Quick Game Profiles
              </span>
              {activeProfileId && (
                <button
                  onClick={exitActiveGame}
                  className="text-[11px] text-red-400 hover:underline cursor-pointer"
                >
                  Exit Profile
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profiles.map((p) => {
                const active = activeProfileId === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => (active ? exitActiveGame() : launchGameProfile(p.exeName))}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                      active
                        ? 'bg-red-500/20 border-red-500/60 text-white'
                        : 'bg-[#0E1014] border-white/[0.07] text-zinc-300 hover:border-white/[0.18]'
                    }`}
                  >
                    <Sparkles className="w-3 h-3 inline mr-1 opacity-75" />
                    {p.title}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Progressive Disclosure: Advanced Controls Drawer */}
      <div className="calm-card overflow-hidden">
        <button
          onClick={() => toggleAdvancedDrawer('boost')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4" style={{ color: effectiveAccentHex }} />
            <span className="text-xs font-semibold text-zinc-200">
              Advanced Controls — Network QoS Engine, Full OSD Builder, Game Rules & Mouse Macros
            </span>
          </div>
          {advancedOpen.boost ? (
            <ChevronDown className="w-4 h-4 text-zinc-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-zinc-400" />
          )}
        </button>

        {advancedOpen.boost && (
          <div className="border-t border-white/[0.08] p-5 space-y-4 bg-[#12151B]">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['network', 'Network QoS & Split Routing'],
                  ['osd', 'Custom OSD Designer'],
                  ['profiles', 'Per-Game Auto-Switch Rules'],
                  ['peripherals', 'Peripherals, DPI & Macros'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setAdvSection(id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    advSection === id
                      ? 'bg-[#1D212B] border-red-500/50 text-white'
                      : 'bg-[#0E1014] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {advSection === 'network' && <NetworkBoost />}
            {advSection === 'osd' && <OsdOverlay />}
            {advSection === 'profiles' && <GameProfiles />}
            {advSection === 'peripherals' && <PeripheralsStudio />}
          </div>
        )}
      </div>
    </div>
  );
};
