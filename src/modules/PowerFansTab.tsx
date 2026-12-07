import React, { useState } from 'react';
import {
  BatteryCharging,
  ChevronDown,
  ChevronRight,
  Cpu,
  Fan,
  Flame,
  Gauge,
  Leaf,
  MemoryStick,
  PlugZap,
  Sliders,
} from 'lucide-react';
import type { PowerPreset } from '../types/hal';
import { useBadOmen } from '../state/useBadOmenStore';
import { ThermalsPower } from './ThermalsPower';
import { TuningMux } from './TuningMux';

const MODE_CARDS: Array<{
  id: Exclude<PowerPreset, 'custom'>;
  title: string;
  hotkey: string;
  spec: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'eco',
    title: 'Eco',
    hotkey: 'Ctrl+Alt+1',
    spec: '25W CPU • 55W GPU',
    desc: 'Cool, near-silent fans & maximum battery life',
    icon: <Leaf className="w-5 h-5 text-emerald-400" />,
  },
  {
    id: 'balanced',
    title: 'Balanced',
    hotkey: 'Ctrl+Alt+2',
    spec: '45W CPU • 100W GPU',
    desc: 'Smart thermal equilibrium for daily work & gaming',
    icon: <Gauge className="w-5 h-5 text-sky-400" />,
  },
  {
    id: 'performance',
    title: 'Performance',
    hotkey: 'Ctrl+Alt+3',
    spec: '65W CPU • 115W GPU',
    desc: 'Full thermal headroom & fast fan ramp for high FPS',
    icon: <Flame className="w-5 h-5 text-red-400" />,
  },
];

export const PowerFansTab: React.FC = () => {
  const {
    powerLimits,
    selectPowerPreset,
    telemetry,
    display,
    advancedOpen,
    toggleAdvancedDrawer,
    setOnBattery,
    setSimWorkloadMode,
    sim,
    effectiveAccentHex,
  } = useBadOmen();

  const [advSection, setAdvSection] = useState<'thermals' | 'undervolt'>('thermals');

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-white tracking-tight">Power & Fans</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            One-click thermal modes and live CPU/GPU sensor monitoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() =>
              setSimWorkloadMode(sim.workloadMode === 'idle' ? 'gaming' : 'idle')
            }
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-colors cursor-pointer ${
              sim.workloadMode !== 'idle'
                ? 'bg-red-500/15 border-red-500/50 text-red-200'
                : 'bg-[#161920] border-white/[0.08] text-zinc-300 hover:text-white'
            }`}
            title="Test fan RPM & wattage scaling under load"
          >
            <Flame className="w-3.5 h-3.5 text-red-400" />
            <span>{sim.workloadMode === 'idle' ? 'Simulate Load Test' : 'Load Test Active'}</span>
          </button>

          <button
            onClick={() => setOnBattery(!sim.onBattery)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#161920] border border-white/[0.08] text-xs text-zinc-300 hover:text-white cursor-pointer"
            title="Click to simulate switching between AC Power and Battery"
          >
            {telemetry.onBattery ? (
              <>
                <BatteryCharging className="w-4 h-4 text-amber-400" />
                <span>On Battery ({telemetry.batteryPct.toFixed(0)}%)</span>
              </>
            ) : (
              <>
                <PlugZap className="w-4 h-4 text-emerald-400" />
                <span>AC Adapter Connected</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 3 Big 1-Click Mode Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {MODE_CARDS.map((card) => {
          const active = powerLimits.preset === card.id;
          return (
            <button
              key={card.id}
              onClick={() => selectPowerPreset(card.id, false)}
              className={`calm-card p-5 text-left transition-all cursor-pointer ${
                active ? 'bg-[#1B1F29] border-red-500/60 shadow-lg' : 'hover:border-white/[0.16]'
              }`}
              style={
                active
                  ? {
                      borderColor: effectiveAccentHex,
                      boxShadow: `0 8px 30px -12px rgba(var(--omen-accent-rgb), 0.35)`,
                    }
                  : undefined
              }
            >
              <div className="flex items-center justify-between mb-3">
                <div className="p-2.5 rounded-xl bg-[#0E1014] border border-white/[0.06]">
                  {card.icon}
                </div>
                <kbd className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-[#0E1014] border border-white/[0.07] text-zinc-400">
                  {card.hotkey}
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">{card.title}</h2>
                {active && (
                  <span
                    className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-500/15 text-red-300"
                    style={{ color: effectiveAccentHex }}
                  >
                    Active
                  </span>
                )}
              </div>
              <div className="text-xs font-mono-tabular text-zinc-300 mt-1">{card.spec}</div>
              <p className="text-xs text-zinc-500 mt-2">{card.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Clean Live Temperature & RPM Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="calm-card p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-red-400" /> CPU Temperature
            </span>
            <span className="font-mono-tabular text-zinc-300">
              {telemetry.cpuPackageW.toFixed(0)}W
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-white">
            {telemetry.cpuTempC.toFixed(1)}°C
          </div>
          <div className="h-1.5 rounded-full bg-[#0E1014] overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, telemetry.cpuTempC)}%`,
                backgroundColor:
                  telemetry.cpuTempC > 85 ? '#EF4444' : telemetry.cpuTempC > 72 ? '#F59E0B' : '#22C55E',
              }}
            />
          </div>
        </div>

        <div className="calm-card p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-orange-400" /> GPU Temperature
            </span>
            <span className="font-mono-tabular text-zinc-300">{telemetry.gpuTgpW.toFixed(0)}W</span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-white">
            {telemetry.gpuTempC.toFixed(1)}°C
          </div>
          <div className="h-1.5 rounded-full bg-[#0E1014] overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, telemetry.gpuTempC)}%`,
                backgroundColor:
                  telemetry.gpuTempC > 84 ? '#EF4444' : telemetry.gpuTempC > 72 ? '#F59E0B' : '#38BDF8',
              }}
            />
          </div>
        </div>

        <div className="calm-card p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Fan className="w-4 h-4 text-sky-400" /> Cooling Fans
            </span>
            <span className="font-mono-tabular text-zinc-300">
              {telemetry.cpuFanDutyPct}% / {telemetry.gpuFanDutyPct}%
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-white">
            {telemetry.cpuFanRpm} <span className="text-xs font-normal text-zinc-400">RPM</span>
          </div>
          <div className="text-[11px] text-zinc-500 font-mono-tabular">
            CPU {telemetry.cpuFanRpm} RPM • GPU {telemetry.gpuFanRpm} RPM
          </div>
        </div>

        <div className="calm-card p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <MemoryStick className="w-4 h-4 text-purple-400" /> System Memory
            </span>
            <span className="font-mono-tabular text-zinc-300">{display.activeRefreshHz}Hz</span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-white">
            {(telemetry.ramUsedMb / 1024).toFixed(1)}{' '}
            <span className="text-xs font-normal text-zinc-400">
              / {(telemetry.ramTotalMb / 1024).toFixed(0)} GB
            </span>
          </div>
          <div className="text-[11px] text-zinc-500 font-mono-tabular">
            Standby cache: {(telemetry.ramStandbyMb / 1024).toFixed(1)} GB
          </div>
        </div>
      </div>

      {/* Progressive Disclosure: Advanced Controls Drawer */}
      <div className="calm-card overflow-hidden">
        <button
          onClick={() => toggleAdvancedDrawer('power')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4" style={{ color: effectiveAccentHex }} />
            <span className="text-xs font-semibold text-zinc-200">
              Advanced Controls — Custom Fan Curves, CPU PL1/PL2 Wattage & Undervolting
            </span>
          </div>
          {advancedOpen.power ? (
            <ChevronDown className="w-4 h-4 text-zinc-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-zinc-400" />
          )}
        </button>

        {advancedOpen.power && (
          <div className="border-t border-white/[0.08] p-5 space-y-4 bg-[#12151B]">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setAdvSection('thermals')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                  advSection === 'thermals'
                    ? 'bg-[#1D212B] border-red-500/50 text-white'
                    : 'bg-[#0E1014] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Wattage Limits & Fan Curves
              </button>
              <button
                onClick={() => setAdvSection('undervolt')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                  advSection === 'undervolt'
                    ? 'bg-[#1D212B] border-red-500/50 text-white'
                    : 'bg-[#0E1014] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                CPU Undervolt, GPU Clocks & Watchdog
              </button>
            </div>

            {advSection === 'thermals' ? <ThermalsPower /> : <TuningMux />}
          </div>
        )}
      </div>
    </div>
  );
};
