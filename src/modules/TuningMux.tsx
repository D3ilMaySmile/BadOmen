import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Cpu,
  Monitor,
  Palette,
  Play,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { ColorGamut, MuxMode, OverdriveLevel } from '../types/hal';
import { useBadOmen } from '../state/useBadOmenStore';

export const TuningMux: React.FC = () => {
  const {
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
    hardwareInfo,
    sim,
    effectiveAccentHex,
  } = useBadOmen();

  const [subTab, setSubTab] = useState<'tuning' | 'mux'>('tuning');

  const isIntel = undervolt.vendorMode === 'intel_fivr_msr';
  const unitLabel = isIntel ? 'mV' : 'CO';
  const minOffset = isIntel ? -180 : -40;
  const maxOffset = isIntel ? 50 : 15;

  const refreshOptions = useMemo(() => {
    const base = hardwareInfo?.supportedRefreshRates?.length
      ? hardwareInfo.supportedRefreshRates
      : [60, 120, 180];
    const merged = Array.from(new Set([...base, 60, 120, 180])).sort((a, b) => a - b);
    return merged;
  }, [hardwareInfo?.supportedRefreshRates]);

  const panelResolution = hardwareInfo?.panelResolution ?? '2560x1600 (2.5K)';

  const setGlobalOffset = (val: number) => {
    updateUndervolt({
      ...undervolt,
      globalOffsetMv: val,
      perCoreOffsetsMv: undervolt.syncAllCores
        ? undervolt.perCoreOffsetsMv.map(() => val)
        : undervolt.perCoreOffsetsMv,
    });
  };

  const setPerCoreOffset = (idx: number, val: number) => {
    const next = [...undervolt.perCoreOffsetsMv];
    next[idx] = val;
    updateUndervolt({
      ...undervolt,
      syncAllCores: false,
      perCoreOffsetsMv: next,
    });
  };

  return (
    <div className="space-y-4">
      {/* Header + Sub-module Switcher */}
      <div className="bg-[#0D0F14] border border-red-500/20 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-red-400" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-100">
              Undervolting, RTX 5050 Tuning & 180Hz MUX Router
            </h2>
            <p className="text-[11px] text-zinc-400">
              Ryzen 7 260 Curve Optimizer • RTX 5050 V/F Lock • Boot Watchdog • 2.5K 180Hz MUX & Gamut
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-[#08090C] p-1 rounded border border-white/[0.08] text-xs">
          <button
            onClick={() => setSubTab('tuning')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              subTab === 'tuning'
                ? 'bg-red-500/20 text-red-200 border border-red-500/45'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            CPU/GPU Tuning & Watchdog
          </button>
          <button
            onClick={() => setSubTab('mux')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              subTab === 'mux'
                ? 'bg-red-500/20 text-red-200 border border-red-500/45'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            2.5K 180Hz Display & MUX
          </button>
        </div>
      </div>

      {subTab === 'tuning' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          {/* CPU Undervolt & Curve Optimizer */}
          <div className="xl:col-span-6 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2">
              <span className="font-semibold uppercase tracking-wider text-zinc-200">
                CPU Voltage & Curve Optimizer
              </span>
              <select
                value={undervolt.vendorMode}
                onChange={(e) =>
                  updateUndervolt({
                    ...undervolt,
                    vendorMode: e.target.value as typeof undervolt.vendorMode,
                    globalOffsetMv: e.target.value === 'intel_fivr_msr' ? -85 : -20,
                    perCoreOffsetsMv: Array(8).fill(
                      e.target.value === 'intel_fivr_msr' ? -85 : -20
                    ),
                  })
                }
                className="px-2 py-1 rounded bg-[#08090C] border border-white/10 text-[11px] text-zinc-200"
              >
                <option value="amd_curve_optimizer">AMD Ryzen SMU Curve Optimizer (CO)</option>
                <option value="intel_fivr_msr">Intel FIVR MSR (0x150 mV)</option>
              </select>
            </div>

            <div className="p-2.5 rounded bg-[#08090C] border border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-zinc-300 font-medium">
                  Global {isIntel ? 'Core Voltage Offset' : 'All-Core CO Magnitude'}
                </span>
                <span className="font-mono-tabular text-sm font-bold text-red-400">
                  {undervolt.globalOffsetMv > 0 ? '+' : ''}
                  {undervolt.globalOffsetMv} {unitLabel}
                </span>
              </div>
              <input
                type="range"
                min={minOffset}
                max={maxOffset}
                value={undervolt.globalOffsetMv}
                onChange={(e) => setGlobalOffset(Number(e.target.value))}
                className="w-full"
              />
              <div className="flex items-center justify-between text-[10px] text-zinc-400">
                <span>Aggressive ({minOffset} {unitLabel})</span>
                <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={undervolt.syncAllCores}
                    onChange={(e) =>
                      updateUndervolt({
                        ...undervolt,
                        syncAllCores: e.target.checked,
                        perCoreOffsetsMv: e.target.checked
                          ? undervolt.perCoreOffsetsMv.map(() => undervolt.globalOffsetMv)
                          : undervolt.perCoreOffsetsMv,
                      })
                    }
                  />
                  Sync All Cores
                </label>
                <span>+{maxOffset} {unitLabel}</span>
              </div>
            </div>

            {/* Per-Core Sliders */}
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                Per-Core Offset Trim (C0 – C7)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {undervolt.perCoreOffsetsMv.map((val, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded bg-[#08090C] border border-white/[0.06] space-y-1"
                  >
                    <div className="flex justify-between font-mono-tabular text-[11px]">
                      <span className="text-zinc-400">CORE {idx}</span>
                      <span className="text-zinc-100">
                        {val > 0 ? '+' : ''}
                        {val} {unitLabel}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={minOffset}
                      max={maxOffset}
                      value={val}
                      onChange={(e) => setPerCoreOffset(idx, Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* GPU V/F Tuning + Validation Watchdog */}
          <div className="xl:col-span-6 space-y-3">
            {/* GPU Clocks & V/F Curve */}
            <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                <span className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-red-400" /> RTX 5050 Frequency & V/F Lock (NVAPI)
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gpuTuning.vfLockEnabled}
                    onChange={(e) =>
                      updateGpuTuning({ ...gpuTuning, vfLockEnabled: e.target.checked })
                    }
                  />
                  Lock V/F Point
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-2.5 rounded bg-[#08090C] border border-white/[0.06]">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-400">Core Clock Offset</span>
                    <span className="font-mono-tabular text-red-300">
                      {gpuTuning.coreOffsetMhz > 0 ? '+' : ''}
                      {gpuTuning.coreOffsetMhz} MHz
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-300}
                    max={300}
                    step={15}
                    value={gpuTuning.coreOffsetMhz}
                    onChange={(e) =>
                      updateGpuTuning({ ...gpuTuning, coreOffsetMhz: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>

                <div className="p-2.5 rounded bg-[#08090C] border border-white/[0.06]">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-400">GDDR7 / VRAM Offset</span>
                    <span className="font-mono-tabular text-orange-300">
                      {gpuTuning.vramOffsetMhz > 0 ? '+' : ''}
                      {gpuTuning.vramOffsetMhz} MHz
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-500}
                    max={1500}
                    step={50}
                    value={gpuTuning.vramOffsetMhz}
                    onChange={(e) =>
                      updateGpuTuning({ ...gpuTuning, vramOffsetMhz: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
              </div>

              {/* V/F Curve Visualization */}
              <div className="p-2.5 rounded bg-[#08090C] border border-white/[0.06] space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono-tabular text-zinc-400">
                  <span>
                    V/F Curve (
                    {gpuTuning.vfLockEnabled
                      ? `LOCKED @ ${gpuTuning.lockedVoltageMv}mV / ${gpuTuning.lockedFreqMhz}MHz`
                      : 'Dynamic Boost Curve'}
                    )
                  </span>
                  <span>725mV → 1065mV</span>
                </div>
                <svg viewBox="0 0 460 115" className="w-full h-24">
                  <line x1="20" y1="95" x2="445" y2="95" stroke="rgba(255,255,255,0.08)" />
                  <path
                    d={gpuTuning.vfCurve
                      .map((pt, i) => {
                        const x = 25 + ((pt.voltageMv - 700) / 380) * 410;
                        const boostedFreq = Math.min(
                          2950,
                          gpuTuning.vfLockEnabled && pt.voltageMv >= gpuTuning.lockedVoltageMv
                            ? gpuTuning.lockedFreqMhz
                            : pt.frequencyMhz + gpuTuning.coreOffsetMhz
                        );
                        const y = 95 - ((boostedFreq - 1200) / 1800) * 80;
                        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                      })
                      .join(' ')}
                    fill="none"
                    stroke={effectiveAccentHex}
                    strokeWidth="2.5"
                  />
                  {gpuTuning.vfCurve.map((pt, i) => {
                    const x = 25 + ((pt.voltageMv - 700) / 380) * 410;
                    const boostedFreq = Math.min(
                      2950,
                      gpuTuning.vfLockEnabled && pt.voltageMv >= gpuTuning.lockedVoltageMv
                        ? gpuTuning.lockedFreqMhz
                        : pt.frequencyMhz + gpuTuning.coreOffsetMhz
                    );
                    const y = 95 - ((boostedFreq - 1200) / 1800) * 80;
                    return (
                      <circle
                        key={i}
                        cx={x}
                        cy={y}
                        r={
                          pt.voltageMv === gpuTuning.lockedVoltageMv && gpuTuning.vfLockEnabled
                            ? 5.5
                            : 3.5
                        }
                        fill={
                          pt.voltageMv === gpuTuning.lockedVoltageMv && gpuTuning.vfLockEnabled
                            ? '#F59E0B'
                            : '#FFFFFF'
                        }
                        onClick={() =>
                          updateGpuTuning({
                            ...gpuTuning,
                            vfLockEnabled: true,
                            lockedVoltageMv: pt.voltageMv,
                            lockedFreqMhz: pt.frequencyMhz + gpuTuning.coreOffsetMhz,
                          })
                        }
                        className="cursor-pointer"
                      />
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Built-in Validation & Boot Watchdog */}
            <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                <span className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                  {watchdog.armed ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                  )}
                  Stability Validator & Boot-Flag Watchdog
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={watchdog.armed}
                    onChange={(e) => toggleWatchdogArmed(e.target.checked)}
                  />
                  Watchdog Armed
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2 font-mono-tabular text-[11px]">
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.06]">
                  <div className="text-[9px] text-zinc-500">WHEA CORRECTABLE</div>
                  <div
                    className={`text-sm font-bold ${
                      watchdog.wheaCorrectableCount > 0 ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {watchdog.wheaCorrectableCount}
                  </div>
                </div>
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.06]">
                  <div className="text-[9px] text-zinc-500">WHEA FATAL</div>
                  <div className="text-sm font-bold text-zinc-200">
                    {watchdog.wheaUncorrectableCount}
                  </div>
                </div>
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.06]">
                  <div className="text-[9px] text-zinc-500">BOOT FLAG</div>
                  <div
                    className={`text-sm font-bold ${
                      watchdog.bootFlagDirty ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {watchdog.bootFlagDirty ? 'TESTING' : 'CLEAN'}
                  </div>
                </div>
              </div>

              {watchdog.stressRunning && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono-tabular text-red-300">
                    <span>Running AVX2 + RTX 5050 Transient Check...</span>
                    <span>{watchdog.stressProgressPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-red-500 transition-all duration-300"
                      style={{ width: `${watchdog.stressProgressPct}%` }}
                    />
                  </div>
                </div>
              )}

              {watchdog.lastValidationSummary && (
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.06] flex items-center gap-2 text-[11px] text-zinc-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span>{watchdog.lastValidationSummary}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={runTransientStressTest}
                  disabled={watchdog.stressRunning}
                  className="px-3 py-1.5 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-500/45 text-red-200 font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" /> Run AVX2/GPU Validator
                </button>
                <button
                  onClick={simulateWatchdogCrashTrip}
                  className="px-3 py-1.5 rounded bg-[#1A0D11] hover:bg-red-500/25 border border-red-500/40 text-red-200 font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <AlertOctagon className="w-3.5 h-3.5" /> Simulate Crash Trip & Revert
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Module 4: Display & MUX Signal Router (180Hz 2.5K HyperX OMEN 15) */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          {/* MUX Switch Cards + Interactive Signal Topology */}
          <div className="xl:col-span-7 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3.5 text-xs">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
              <span className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                <Monitor className="w-4 h-4 text-red-400" /> GPU MUX Signal Topology
              </span>
              <span className="font-mono-tabular text-[11px] text-zinc-400">
                RTX 5050 Power Rail:{' '}
                <strong
                  className={
                    display.dgpuPowerRailActive ? 'text-emerald-300' : 'text-amber-300'
                  }
                >
                  {display.dgpuPowerRailActive ? 'ONLINE' : 'CUT (0.0W)'}
                </strong>
              </span>
            </div>

            {/* Visual Signal Routing Diagram */}
            <div className="p-3 rounded-md bg-[#08090C] border border-white/[0.07]">
              <svg viewBox="0 0 600 165" className="w-full h-40">
                {/* iGPU Node */}
                <rect x="20" y="20" width="142" height="48" rx="6" fill="#13151D" stroke="#F87171" strokeWidth="1.5" />
                <text x="91" y="41" textAnchor="middle" fill="#F4F4F5" fontSize="11" fontWeight="600">
                  AMD Radeon 780M
                </text>
                <text x="91" y="57" textAnchor="middle" fill="#FCA5A5" fontSize="9" fontFamily="ui-monospace, monospace">
                  Integrated eDP Engine
                </text>

                {/* dGPU Node */}
                <rect
                  x="20"
                  y="95"
                  width="142"
                  height="48"
                  rx="6"
                  fill="#13151D"
                  stroke={display.dgpuPowerRailActive ? '#FF1E3C' : '#3F3F46'}
                  strokeWidth="1.5"
                />
                <text
                  x="91"
                  y="116"
                  textAnchor="middle"
                  fill={display.dgpuPowerRailActive ? '#F4F4F5' : '#71717A'}
                  fontSize="11"
                  fontWeight="600"
                >
                  NVIDIA RTX 5050
                </text>
                <text
                  x="91"
                  y="132"
                  textAnchor="middle"
                  fill={display.dgpuPowerRailActive ? '#FDA4AF' : '#71717A'}
                  fontSize="9"
                  fontFamily="ui-monospace, monospace"
                >
                  {display.dgpuPowerRailActive ? '8 GB GDDR7 • PCIe Active' : 'RAIL POWERED OFF'}
                </text>

                {/* MUX Switch Chip */}
                <rect
                  x="240"
                  y="55"
                  width="120"
                  height="54"
                  rx="6"
                  fill="#1A1115"
                  stroke={effectiveAccentHex}
                  strokeWidth="1.8"
                />
                <text x="300" y="78" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">
                  DISPLAY MUX
                </text>
                <text
                  x="300"
                  y="95"
                  textAnchor="middle"
                  fill={effectiveAccentHex}
                  fontSize="9"
                  fontFamily="ui-monospace, monospace"
                >
                  {display.muxMode.toUpperCase()}
                </text>

                {/* Panel Node */}
                <rect
                  x="432"
                  y="50"
                  width="148"
                  height="64"
                  rx="6"
                  fill="#13151D"
                  stroke="rgba(255,30,60,0.45)"
                  strokeWidth="1.5"
                />
                <text x="506" y="72" textAnchor="middle" fill="#FAFAFA" fontSize="10.5" fontWeight="600">
                  HyperX OMEN 2.5K
                </text>
                <text x="506" y="88" textAnchor="middle" fill="#FF1E3C" fontSize="9.5" fontFamily="ui-monospace, monospace">
                  {panelResolution.split(' ')[0]} • {display.activeRefreshHz} Hz
                </text>
                <text x="506" y="103" textAnchor="middle" fill="#A1A1AA" fontSize="8.5" fontFamily="ui-monospace, monospace">
                  {display.colorGamut.toUpperCase()} • OD: {display.overdrive.toUpperCase()}
                </text>

                {/* Signal Paths */}
                <path
                  d="M 162 44 C 202 44, 202 72, 240 72"
                  fill="none"
                  stroke={display.muxMode === 'discrete_only' ? '#3F3F46' : '#FCA5A5'}
                  strokeWidth={display.muxMode === 'discrete_only' ? 1.5 : 3}
                  strokeDasharray={display.muxMode === 'discrete_only' ? '4 4' : undefined}
                />
                <path
                  d="M 162 119 C 202 119, 202 92, 240 92"
                  fill="none"
                  stroke={
                    display.muxMode === 'igpu_eco'
                      ? '#3F3F46'
                      : display.muxMode === 'ms_hybrid'
                        ? '#FB923C'
                        : '#FF1E3C'
                  }
                  strokeWidth={display.muxMode === 'igpu_eco' ? 1.5 : 3}
                  strokeDasharray={display.muxMode === 'igpu_eco' ? '4 4' : undefined}
                />
                <line x1="360" y1="82" x2="432" y2="82" stroke={effectiveAccentHex} strokeWidth="3" />
              </svg>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    mode: 'ms_hybrid',
                    title: 'MSHybrid (Optimus)',
                    desc: 'Radeon 780M drives 2.5K 180Hz panel; RTX 5050 renders via shared copy buffer.',
                  },
                  {
                    mode: 'advanced_optimus',
                    title: 'NVIDIA Advanced Optimus',
                    desc: 'Dynamic no-reboot MUX switch to RTX 5050 on fullscreen launch (+G-SYNC 180Hz).',
                  },
                  {
                    mode: 'discrete_only',
                    title: 'Discrete GPU Only',
                    desc: 'Hardwires RTX 5050 directly to 2.5K panel. Lowest latency (BIOS MUX latch).',
                  },
                  {
                    mode: 'igpu_eco',
                    title: 'iGPU Eco Mode',
                    desc: 'Cuts RTX 5050 PCIe power rail (0.0W) on battery; runs purely on Radeon 780M.',
                  },
                ] as Array<{ mode: MuxMode; title: string; desc: string }>
              ).map((item) => {
                const active = display.muxMode === item.mode;
                return (
                  <button
                    key={item.mode}
                    onClick={() => setMuxMode(item.mode)}
                    className={`p-3 rounded-md border text-left cursor-pointer transition-colors space-y-1 ${
                      active
                        ? 'bg-[#191116] border-red-500/60 text-white'
                        : 'bg-[#08090C] border-white/[0.07] text-zinc-300 hover:border-red-500/35'
                    }`}
                  >
                    <div className="font-semibold flex items-center justify-between">
                      <span>{item.title}</span>
                      {active && (
                        <span className="text-[10px] font-mono-tabular text-red-400">ACTIVE</span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">{item.desc}</p>
                  </button>
                );
              })}
            </div>

            {display.pendingReboot && (
              <div className="p-2.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[11px]">
                BIOS MUX latch queued for Discrete GPU Only — reboot or switch to Advanced Optimus for instant hot-swap.
              </div>
            )}
          </div>

          {/* Panel Refresh (2.5K 180Hz), Overdrive & Hardware Gamut Clamping */}
          <div className="xl:col-span-5 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-4 text-xs">
            <div className="border-b border-white/[0.08] pb-2 flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-red-400" /> 2.5K Panel Timing & Gamut Clamp
              </span>
              <span className="font-mono-tabular text-[11px] text-red-300">
                {sim.onBattery ? 'Battery' : 'AC'}: {display.activeRefreshHz}Hz
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>AC Target Refresh Rate</span>
                <span className="font-mono-tabular text-zinc-300">{panelResolution}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 font-mono-tabular">
                {refreshOptions.map((hz) => (
                  <button
                    key={hz}
                    onClick={() =>
                      updatePanelControls(
                        hz,
                        display.batteryRefreshHz,
                        display.autoSwitchBatteryHz,
                        display.overdrive,
                        display.colorGamut
                      )
                    }
                    className={`py-1.5 rounded border cursor-pointer ${
                      display.acRefreshHz === hz
                        ? 'bg-red-500/20 border-red-500/55 text-red-200 font-semibold'
                        : 'bg-[#08090C] border-white/[0.07] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {hz}Hz
                  </button>
                ))}
              </div>
            </div>

            <div className="p-2.5 rounded bg-[#08090C] border border-white/[0.07] space-y-2">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-zinc-200 font-medium">
                  Auto-Switch Refresh Rate on Battery
                </span>
                <input
                  type="checkbox"
                  checked={display.autoSwitchBatteryHz}
                  onChange={(e) =>
                    updatePanelControls(
                      display.acRefreshHz,
                      display.batteryRefreshHz,
                      e.target.checked,
                      display.overdrive,
                      display.colorGamut
                    )
                  }
                />
              </label>
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>Battery Target Hz</span>
                <div className="flex gap-1.5 font-mono-tabular">
                  {([60, 120] as const).map((hz) => (
                    <button
                      key={hz}
                      onClick={() =>
                        updatePanelControls(
                          display.acRefreshHz,
                          hz,
                          display.autoSwitchBatteryHz,
                          display.overdrive,
                          display.colorGamut
                        )
                      }
                      className={`px-2 py-0.5 rounded border cursor-pointer ${
                        display.batteryRefreshHz === hz
                          ? 'bg-red-500/20 border-red-500/45 text-red-200'
                          : 'bg-[#12141B] border-white/[0.07] text-zinc-400'
                      }`}
                    >
                      {hz}Hz
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] text-zinc-400">Pixel Response Overdrive (3ms GTG)</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['off', 'normal', 'extreme'] as OverdriveLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() =>
                      updatePanelControls(
                        display.acRefreshHz,
                        display.batteryRefreshHz,
                        display.autoSwitchBatteryHz,
                        lvl,
                        display.colorGamut
                      )
                    }
                    className={`py-1.5 rounded border uppercase text-[11px] font-medium cursor-pointer ${
                      display.overdrive === lvl
                        ? 'bg-red-500/20 border-red-500/55 text-red-200'
                        : 'bg-[#08090C] border-white/[0.07] text-zinc-400'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] text-zinc-400">
                Hardware ICC / 3DLUT Gamut Clamp
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['srgb', '100% sRGB'],
                    ['dci_p3', 'DCI-P3'],
                    ['native', 'Native Wide'],
                  ] as Array<[ColorGamut, string]>
                ).map(([g, label]) => (
                  <button
                    key={g}
                    onClick={() =>
                      updatePanelControls(
                        display.acRefreshHz,
                        display.batteryRefreshHz,
                        display.autoSwitchBatteryHz,
                        display.overdrive,
                        g
                      )
                    }
                    className={`py-1.5 rounded border text-[11px] font-medium cursor-pointer ${
                      display.colorGamut === g
                        ? 'bg-red-500/20 border-red-500/55 text-red-200'
                        : 'bg-[#08090C] border-white/[0.07] text-zinc-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Gamut Triangle Preview */}
              <div className="p-2 rounded bg-[#08090C] border border-white/[0.06] flex items-center gap-3">
                <svg viewBox="0 0 110 100" className="w-24 h-20 shrink-0">
                  <polygon
                    points="55,8 14,88 96,88"
                    fill="rgba(255,255,255,0.04)"
                    stroke="rgba(255,255,255,0.2)"
                  />
                  <polygon
                    points={
                      display.colorGamut === 'srgb'
                        ? '55,26 28,80 82,80'
                        : display.colorGamut === 'dci_p3'
                          ? '55,15 20,84 91,84'
                          : '55,10 15,87 95,87'
                    }
                    fill="rgba(255,30,60,0.2)"
                    stroke={effectiveAccentHex}
                    strokeWidth="2"
                  />
                </svg>
                <div className="text-[11px] text-zinc-400 space-y-1">
                  <div className="text-zinc-200 font-semibold">
                    Active Clamp: {display.colorGamut.toUpperCase()}
                  </div>
                  <p className="leading-snug">
                    {display.colorGamut === 'srgb'
                      ? 'Clamps wide-gamut oversaturation for accurate 100% sRGB content.'
                      : display.colorGamut === 'dci_p3'
                        ? 'Rich DCI-P3 cinema gamut with calibrated 6500K white point.'
                        : 'Unclamped raw 2.5K panel primaries for maximum punch.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
