import React from 'react';
import {
  Cpu,
  Flame,
  HelpCircle,
  Keyboard,
  Search,
  Sparkles,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import type { ModuleId } from '../types/hal';
import { useBadOmen } from '../state/useBadOmenStore';

const TABS: Array<{ id: ModuleId; label: string; keyNum: string; icon: React.ReactNode }> = [
  { id: 'lighting', label: 'Lighting', keyNum: '1', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'power', label: 'Power & Fans', keyNum: '2', icon: <Flame className="w-4 h-4" /> },
  { id: 'boost', label: 'Game Boost', keyNum: '3', icon: <Zap className="w-4 h-4" /> },
  { id: 'shortcuts', label: 'Shortcuts & Setup', keyNum: '4', icon: <Keyboard className="w-4 h-4" /> },
];

export const TopTelemetryStrip: React.FC = () => {
  const {
    activeModule,
    setActiveModule,
    telemetry,
    powerLimits,
    hardwareInfo,
    trayOpen,
    setTrayOpen,
    setCommandPaletteOpen,
    setCheatSheetOpen,
    effectiveAccentHex,
  } = useBadOmen();

  return (
    <header className="h-14 shrink-0 border-b border-white/[0.08] bg-[#0E1014] px-5 flex items-center justify-between gap-4 select-none">
      {/* Brand Mark */}
      <div className="flex items-center gap-3 shrink-0">
        <div
          className="h-8 w-8 rounded-lg border flex items-center justify-center transition-colors"
          style={{
            borderColor: `rgba(var(--omen-accent-rgb), 0.45)`,
            backgroundColor: `rgba(var(--omen-accent-rgb), 0.12)`,
          }}
        >
          <Zap className="w-4 h-4" style={{ color: effectiveAccentHex }} />
        </div>
        <div className="leading-tight">
          <div className="text-xs font-bold tracking-[0.2em] text-zinc-100">BAD OMEN</div>
          <div className="text-[10px] text-zinc-500 font-mono-tabular">
            {hardwareInfo ? hardwareInfo.model : 'HyperX OMEN 15'}
          </div>
        </div>
      </div>

      {/* 4 Streamlined Top-Level Tabs */}
      <nav aria-label="Primary Tabs" className="flex items-center gap-1.5 bg-[#161920] p-1 rounded-xl border border-white/[0.06]">
        {TABS.map((tab) => {
          const active = activeModule === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveModule(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                active
                  ? 'bg-[#222632] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03]'
              }`}
              style={
                active
                  ? {
                      boxShadow: `inset 0 -2px 0 0 ${effectiveAccentHex}`,
                    }
                  : undefined
              }
            >
              <span style={active ? { color: effectiveAccentHex } : undefined}>{tab.icon}</span>
              <span>{tab.label}</span>
              <kbd className="hidden sm:inline-block text-[10px] font-mono-tabular px-1.5 py-0.2 rounded bg-[#0E1014] text-zinc-500 border border-white/[0.06]">
                {tab.keyNum}
              </kbd>
            </button>
          );
        })}
      </nav>

      {/* Right Calm Controls & Compact Telemetry */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          title={`CPU ${telemetry.cpuTempC.toFixed(1)}°C • GPU ${telemetry.gpuTempC.toFixed(1)}°C • ${powerLimits.preset.toUpperCase()} • ${telemetry.appRamMb.toFixed(1)} MB RAM`}
          className="hidden lg:flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#161920] border border-white/[0.07] font-mono-tabular text-[11px] text-zinc-300"
        >
          <Cpu className="w-3.5 h-3.5" style={{ color: effectiveAccentHex }} />
          <span>{telemetry.cpuTempC.toFixed(0)}°C</span>
          <span className="text-zinc-600">•</span>
          <span>GPU {telemetry.gpuTempC.toFixed(0)}°C</span>
          <span className="text-zinc-600">•</span>
          <span className="text-zinc-400 capitalize">{powerLimits.preset}</span>
        </div>

        <button
          onClick={() => setCommandPaletteOpen(true)}
          title="Open Command Palette (Ctrl + K)"
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#161920] border border-white/[0.08] text-xs text-zinc-400 hover:text-white hover:border-white/[0.16] transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden xl:inline text-[11px]">Search</span>
          <kbd className="text-[10px] font-mono-tabular px-1.5 rounded bg-[#0E1014] border border-white/[0.07] text-zinc-400">
            Ctrl K
          </kbd>
        </button>

        <button
          onClick={() => setCheatSheetOpen(true)}
          title="Keyboard Shortcuts (?)"
          className="p-2 rounded-lg bg-[#161920] border border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/[0.16] transition-colors cursor-pointer"
          aria-label="Open keyboard shortcuts"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        <button
          onClick={() => setTrayOpen(!trayOpen)}
          title="Tray Quick-Switcher"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
            trayOpen
              ? 'bg-red-500/15 border-red-500/50 text-white'
              : 'bg-[#161920] border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.16]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: effectiveAccentHex }} />
          <span className="hidden md:inline text-[11px]">Tray</span>
        </button>
      </div>
    </header>
  );
};
