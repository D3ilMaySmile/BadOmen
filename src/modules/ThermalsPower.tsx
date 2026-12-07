import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Cpu,
  Fan,
  Flame,
  Gauge,
  Plus,
  Zap,
} from 'lucide-react';
import type { FanCurveConfig, FanPoint, PowerPreset } from '../types/hal';
import { evaluateFanCurveDuty } from '../services/telemetrySim';
import { useBadOmen } from '../state/useBadOmenStore';

const MIN_TEMP = 30;
const MAX_TEMP = 100;

export const ThermalsPower: React.FC = () => {
  const {
    telemetry,
    history,
    powerLimits,
    selectPowerPreset,
    updatePowerLimits,
    cpuFanCurve,
    gpuFanCurve,
    updateFanCurve,
    sim,
    setSimWorkloadMode,
    effectiveAccentHex,
  } = useBadOmen();

  const [activeFan, setActiveFan] = useState<'cpu' | 'gpu'>('cpu');
  const [draggingPointIdx, setDraggingPointIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const curve = activeFan === 'cpu' ? cpuFanCurve : gpuFanCurve;
  const currentFanTemp = activeFan === 'cpu' ? telemetry.cpuTempC : telemetry.gpuTempC;
  const currentFanDuty = evaluateFanCurveDuty(curve, currentFanTemp);
  const currentFanRpm = activeFan === 'cpu' ? telemetry.cpuFanRpm : telemetry.gpuFanRpm;

  // Build smooth SVG polyline for Catmull-Rom fan curve
  const fanSplinePath = useMemo(() => {
    const pts: string[] = [];
    for (let temp = MIN_TEMP; temp <= MAX_TEMP; temp += 1) {
      const duty = evaluateFanCurveDuty(curve, temp);
      const x = ((temp - MIN_TEMP) / (MAX_TEMP - MIN_TEMP)) * 520 + 42;
      const y = 210 - (duty / 100) * 180;
      pts.push(`${temp === MIN_TEMP ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [curve]);

  const toChartPos = (tempC: number, dutyPct: number) => ({
    x: ((tempC - MIN_TEMP) / (MAX_TEMP - MIN_TEMP)) * 520 + 42,
    y: 210 - (dutyPct / 100) * 180,
  });

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingPointIdx === null || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const viewX = ((e.clientX - rect.left) / rect.width) * 580;
    const viewY = ((e.clientY - rect.top) / rect.height) * 245;

    const rawTemp = Math.round(MIN_TEMP + ((viewX - 42) / 520) * (MAX_TEMP - MIN_TEMP));
    const rawDuty = Math.round(((210 - viewY) / 180) * 100);

    const sorted = [...curve.points];
    const minNeighbor = draggingPointIdx > 0 ? sorted[draggingPointIdx - 1].tempC + 2 : MIN_TEMP;
    const maxNeighbor =
      draggingPointIdx < sorted.length - 1 ? sorted[draggingPointIdx + 1].tempC - 2 : MAX_TEMP;

    const nextTemp = Math.max(minNeighbor, Math.min(maxNeighbor, rawTemp));
    const nextDuty = Math.max(0, Math.min(100, rawDuty));

    sorted[draggingPointIdx] = { tempC: nextTemp, dutyPct: nextDuty };
    updateFanCurve({ ...curve, presetName: 'Custom Spline', points: sorted });
  };

  const handleAddPoint = () => {
    if (curve.points.length >= 8) return;
    // Insert midpoint in largest gap
    let bestIdx = 0;
    let bestGap = 0;
    for (let i = 0; i < curve.points.length - 1; i++) {
      const gap = curve.points[i + 1].tempC - curve.points[i].tempC;
      if (gap > bestGap) {
        bestGap = gap;
        bestIdx = i;
      }
    }
    if (bestGap < 6) return;
    const p0 = curve.points[bestIdx];
    const p1 = curve.points[bestIdx + 1];
    const inserted: FanPoint = {
      tempC: Math.round((p0.tempC + p1.tempC) / 2),
      dutyPct: Math.round((p0.dutyPct + p1.dutyPct) / 2),
    };
    const next = [...curve.points];
    next.splice(bestIdx + 1, 0, inserted);
    updateFanCurve({ ...curve, presetName: 'Custom Spline', points: next });
  };

  const removePoint = (idx: number) => {
    if (curve.points.length <= 3) return;
    updateFanCurve({
      ...curve,
      presetName: 'Custom Spline',
      points: curve.points.filter((_, i) => i !== idx),
    });
  };

  const applyFanPreset = (preset: 'silent' | 'balanced' | 'max') => {
    const map: Record<'silent' | 'balanced' | 'max', Partial<FanCurveConfig>> = {
      silent: {
        presetName: 'Silent Zero-RPM',
        zeroRpmEnabled: true,
        zeroRpmCutoffC: 52,
        points: [
          { tempC: 45, dutyPct: 0 },
          { tempC: 58, dutyPct: 22 },
          { tempC: 72, dutyPct: 44 },
          { tempC: 84, dutyPct: 68 },
          { tempC: 94, dutyPct: 100 },
        ],
      },
      balanced: {
        presetName: 'Balanced Zero-RPM',
        zeroRpmEnabled: true,
        zeroRpmCutoffC: 46,
        points: [
          { tempC: 40, dutyPct: 0 },
          { tempC: 52, dutyPct: 28 },
          { tempC: 65, dutyPct: 48 },
          { tempC: 78, dutyPct: 74 },
          { tempC: 90, dutyPct: 100 },
        ],
      },
      max: {
        presetName: 'Max Cooling',
        zeroRpmEnabled: false,
        points: [
          { tempC: 35, dutyPct: 45 },
          { tempC: 50, dutyPct: 65 },
          { tempC: 65, dutyPct: 85 },
          { tempC: 75, dutyPct: 100 },
          { tempC: 90, dutyPct: 100 },
        ],
      },
    };
    updateFanCurve({ ...curve, ...map[preset] });
  };

  // Build telemetry history SVG polylines
  const buildWavePath = (values: number[], minV: number, maxV: number, w = 540, h = 110) => {
    if (values.length < 2) return '';
    return values
      .map((val, idx) => {
        const x = (idx / (values.length - 1)) * w;
        const norm = Math.max(0, Math.min(1, (val - minV) / Math.max(1, maxV - minV)));
        const y = h - norm * (h - 14) - 7;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const cpuTempPath = buildWavePath(
    history.map((h) => h.cpuTempC),
    30,
    100
  );
  const gpuTempPath = buildWavePath(
    history.map((h) => h.gpuTempC),
    30,
    100
  );
  const cpuWattPath = buildWavePath(
    history.map((h) => h.cpuPackageW),
    0,
    180
  );
  const gpuWattPath = buildWavePath(
    history.map((h) => h.gpuTgpW),
    0,
    180
  );

  const operatingPos = toChartPos(
    Math.max(MIN_TEMP, Math.min(MAX_TEMP, currentFanTemp)),
    currentFanDuty
  );

  return (
    <div className="space-y-4">
      {/* Header & Instant Power Mode + Load Sim */}
      <div className="bg-[#0D0F14] border border-red-500/20 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-red-400" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-100">
              Thermals, Power Limits & Fan Splines
            </h2>
            <p className="text-[11px] text-zinc-400">
              Ryzen 7 260 + RTX 5050 Telemetry • PL1/PL2/Tau/TGP Envelope • Catmull-Rom Fan Curves
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[#08090C] p-1 rounded border border-white/[0.07]">
            {(['eco', 'balanced', 'performance'] as Array<Exclude<PowerPreset, 'custom'>>).map(
              (preset) => (
                <button
                  key={preset}
                  onClick={() => selectPowerPreset(preset)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold uppercase tracking-wide cursor-pointer ${
                    powerLimits.preset === preset
                      ? 'bg-red-500/20 border border-red-500/55 text-red-200'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              )
            )}
            {powerLimits.preset === 'custom' && (
              <span className="px-2 py-1 rounded text-[11px] font-semibold uppercase bg-amber-500/20 text-amber-200">
                CUSTOM
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 bg-[#08090C] p-1 rounded border border-white/[0.07] text-[10px]">
            <span className="px-1.5 text-zinc-400 uppercase">Load Sim:</span>
            {(['idle', 'gaming', 'avx2_torture'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setSimWorkloadMode(m)}
                className={`px-2 py-1 rounded uppercase font-mono-tabular cursor-pointer ${
                  sim.workloadMode === m
                    ? 'bg-red-500/20 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {m === 'avx2_torture' ? 'AVX2' : m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Telemetry Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-red-400" /> Ryzen 7 260 Package
            </span>
            <span className="font-mono-tabular text-red-300">
              {telemetry.cpuPackageW.toFixed(1)} W
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-zinc-100">
            {telemetry.cpuTempC.toFixed(1)}°C
          </div>
          <div className="text-[10px] font-mono-tabular text-zinc-400">
            Throttle target {powerLimits.thermalThrottleC}°C • Peak{' '}
            {(telemetry.cpuClocksMhz[0] / 1000).toFixed(2)} GHz
          </div>
        </div>

        <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-orange-400" /> RTX 5050 & VRAM
            </span>
            <span className="font-mono-tabular text-orange-300">
              {telemetry.gpuTgpW.toFixed(1)} W
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-zinc-100">
            {telemetry.gpuTempC.toFixed(1)}°C
          </div>
          <div className="text-[10px] font-mono-tabular text-zinc-400">
            {telemetry.gpuClockMhz} MHz • VRAM {(telemetry.vramUsedMb / 1024).toFixed(1)} /{' '}
            {(telemetry.vramTotalMb / 1024).toFixed(0)} GB
          </div>
        </div>

        <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Fan className="w-3.5 h-3.5 text-red-400" /> Dual Blower RPM
            </span>
            <span className="font-mono-tabular text-red-300">
              {telemetry.cpuFanDutyPct}% / {telemetry.gpuFanDutyPct}%
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-zinc-100">
            {telemetry.cpuFanRpm} <span className="text-xs text-zinc-500">/ {telemetry.gpuFanRpm}</span>
          </div>
          <div className="text-[10px] font-mono-tabular text-zinc-400">
            {telemetry.cpuFanRpm === 0 ? 'Zero-RPM Silent Idle Active' : 'Active Dual-Vapor Cooling'}
          </div>
        </div>

        <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <BatteryCharging className="w-3.5 h-3.5 text-amber-400" /> Battery & Rail
            </span>
            <span className="font-mono-tabular text-amber-300">{telemetry.batteryPct}%</span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-zinc-100">
            {telemetry.batteryRateW > 0
              ? `+${telemetry.batteryRateW.toFixed(1)}W`
              : `${telemetry.batteryRateW.toFixed(1)}W`}
          </div>
          <div className="text-[10px] font-mono-tabular text-zinc-400">
            {telemetry.onBattery ? 'Discharging on Battery' : 'AC Fast Charge Active'}
          </div>
        </div>
      </div>

      {/* Waveforms + Per-Core Clocks */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className="xl:col-span-2 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="font-semibold text-zinc-200">Temperature History (30s)</span>
              <div className="flex items-center gap-3 font-mono-tabular text-[10px]">
                <span className="text-red-400">● CPU {telemetry.cpuTempC.toFixed(1)}°C</span>
                <span className="text-orange-400">● GPU {telemetry.gpuTempC.toFixed(1)}°C</span>
              </div>
            </div>
            <svg viewBox="0 0 540 110" className="w-full h-28 bg-[#08090C] rounded border border-white/[0.06]">
              <line x1="0" y1="30" x2="540" y2="30" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
              <line x1="0" y1="70" x2="540" y2="70" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
              <path d={cpuTempPath} fill="none" stroke="#FF1E3C" strokeWidth="2" />
              <path d={gpuTempPath} fill="none" stroke="#FB923C" strokeWidth="2" />
            </svg>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="font-semibold text-zinc-200">Package Power History (W)</span>
              <div className="flex items-center gap-3 font-mono-tabular text-[10px]">
                <span className="text-red-300">● CPU {telemetry.cpuPackageW.toFixed(0)}W</span>
                <span className="text-amber-300">● GPU {telemetry.gpuTgpW.toFixed(0)}W</span>
              </div>
            </div>
            <svg viewBox="0 0 540 110" className="w-full h-28 bg-[#08090C] rounded border border-white/[0.06]">
              <line x1="0" y1="30" x2="540" y2="30" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
              <line x1="0" y1="70" x2="540" y2="70" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
              <path d={cpuWattPath} fill="none" stroke="#EF4444" strokeWidth="2" />
              <path d={gpuWattPath} fill="none" stroke="#F59E0B" strokeWidth="2" />
            </svg>
          </div>
        </div>

        {/* Per-Core Clocks Matrix */}
        <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-zinc-200">Per-Core Clocks (C0–C7)</span>
            <span className="font-mono-tabular text-zinc-400">MHz</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {telemetry.cpuClocksMhz.map((mhz, idx) => (
              <div
                key={idx}
                className="p-1.5 rounded bg-[#08090C] border border-white/[0.06] font-mono-tabular"
              >
                <div className="text-[9px] text-zinc-500">CORE {idx}</div>
                <div className="text-xs font-semibold text-zinc-100">{mhz}</div>
                <div className="mt-1 h-1 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, (mhz / 5600) * 100)}%`,
                      backgroundColor: effectiveAccentHex,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Split: Granular Power Sliders & Interactive Fan Curve Editor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Power Envelope Sliders */}
        <div className="xl:col-span-5 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
            <span className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-red-400" /> Direct Power Limit Overrides
            </span>
            <span className="font-mono-tabular text-[10px] text-zinc-400">
              Ryzen SMU / RTX 5050 TGP
            </span>
          </div>

          {[
            {
              label: 'CPU SPL / PL1 (Sustained Power)',
              val: powerLimits.cpuPl1Watts,
              unit: 'W',
              min: 15,
              max: 80,
              onChange: (v: number) => updatePowerLimits({ cpuPl1Watts: v }),
            },
            {
              label: 'CPU fPPT / PL2 (Short Boost Limit)',
              val: powerLimits.cpuPl2Watts,
              unit: 'W',
              min: 25,
              max: 100,
              onChange: (v: number) => updatePowerLimits({ cpuPl2Watts: v }),
            },
            {
              label: 'Turbo Tau (Boost Time Window)',
              val: powerLimits.turboTauSec,
              unit: 's',
              min: 1,
              max: 56,
              onChange: (v: number) => updatePowerLimits({ turboTauSec: v }),
            },
            {
              label: 'RTX 5050 Base TGP Limit',
              val: powerLimits.gpuTgpWatts,
              unit: 'W',
              min: 35,
              max: 100,
              onChange: (v: number) => updatePowerLimits({ gpuTgpWatts: v }),
            },
            {
              label: 'NVIDIA Dynamic Boost',
              val: powerLimits.gpuDynamicBoostWatts,
              unit: 'W',
              min: 0,
              max: 15,
              onChange: (v: number) => updatePowerLimits({ gpuDynamicBoostWatts: v }),
            },
            {
              label: 'Thermal Throttle Target (TCC)',
              val: powerLimits.thermalThrottleC,
              unit: '°C',
              min: 75,
              max: 100,
              onChange: (v: number) => updatePowerLimits({ thermalThrottleC: v }),
            },
          ].map((s) => (
            <div key={s.label}>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-300">{s.label}</span>
                <span className="font-mono-tabular font-semibold text-red-300">
                  {s.val} {s.unit}
                </span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                value={s.val}
                onChange={(e) => s.onChange(Number(e.target.value))}
                className="w-full"
              />
            </div>
          ))}
        </div>

        {/* Interactive Spline Fan Curve Editor */}
        <div className="xl:col-span-7 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-red-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                Interactive Fan Spline Editor
              </span>
              <div className="flex bg-[#08090C] rounded p-0.5 border border-white/[0.08] text-[11px]">
                {(['cpu', 'gpu'] as const).map((fan) => (
                  <button
                    key={fan}
                    onClick={() => setActiveFan(fan)}
                    className={`px-2.5 py-0.5 rounded uppercase font-semibold cursor-pointer ${
                      activeFan === fan
                        ? 'bg-red-500/25 text-red-200'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {fan} Fan
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                onClick={() => applyFanPreset('silent')}
                className="px-2 py-1 rounded bg-[#08090C] border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
              >
                Silent
              </button>
              <button
                onClick={() => applyFanPreset('balanced')}
                className="px-2 py-1 rounded bg-[#08090C] border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
              >
                Balanced
              </button>
              <button
                onClick={() => applyFanPreset('max')}
                className="px-2 py-1 rounded bg-[#08090C] border border-white/[0.08] text-zinc-300 hover:text-white cursor-pointer"
              >
                Max
              </button>
              <button
                onClick={handleAddPoint}
                className="px-2 py-1 rounded bg-red-500/20 border border-red-500/45 text-red-200 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Point
              </button>
            </div>
          </div>

          <div className="relative bg-[#08090C] rounded-md border border-white/[0.06] p-2">
            <svg
              ref={svgRef}
              viewBox="0 0 580 245"
              onPointerMove={handleSvgPointerMove}
              onPointerUp={() => setDraggingPointIdx(null)}
              onPointerLeave={() => setDraggingPointIdx(null)}
              className="w-full h-56 select-none touch-none"
            >
              {/* Grid lines */}
              {[0, 25, 50, 75, 100].map((pct) => {
                const y = 210 - (pct / 100) * 180;
                return (
                  <g key={pct}>
                    <line
                      x1="42"
                      y1={y}
                      x2="562"
                      y2={y}
                      stroke="rgba(255,255,255,0.06)"
                    />
                    <text
                      x="6"
                      y={y + 3}
                      fill="#64748B"
                      fontSize="10"
                      fontFamily="ui-monospace, monospace"
                    >
                      {pct}%
                    </text>
                  </g>
                );
              })}

              {[30, 40, 50, 60, 70, 80, 90, 100].map((temp) => {
                const x = ((temp - MIN_TEMP) / (MAX_TEMP - MIN_TEMP)) * 520 + 42;
                return (
                  <g key={temp}>
                    <line
                      x1={x}
                      y1="30"
                      x2={x}
                      y2="210"
                      stroke="rgba(255,255,255,0.05)"
                    />
                    <text
                      x={x - 10}
                      y="230"
                      fill="#64748B"
                      fontSize="10"
                      fontFamily="ui-monospace, monospace"
                    >
                      {temp}°C
                    </text>
                  </g>
                );
              })}

              {/* Zero RPM shading */}
              {curve.zeroRpmEnabled && (
                <rect
                  x="42"
                  y="30"
                  width={Math.max(
                    0,
                    ((curve.zeroRpmCutoffC - MIN_TEMP) / (MAX_TEMP - MIN_TEMP)) * 520
                  )}
                  height="180"
                  fill="rgba(255,30,60,0.08)"
                />
              )}

              {/* Spline Path */}
              <path
                d={fanSplinePath}
                fill="none"
                stroke={effectiveAccentHex}
                strokeWidth="2.5"
              />

              {/* Live Operating Point Cursor */}
              <line
                x1={operatingPos.x}
                y1="30"
                x2={operatingPos.x}
                y2="210"
                stroke="rgba(245,158,11,0.55)"
                strokeDasharray="3 3"
              />
              <circle
                cx={operatingPos.x}
                cy={operatingPos.y}
                r="5.5"
                fill="#F59E0B"
                stroke="#0A0C10"
                strokeWidth="1.5"
              />

              {/* Draggable Control Nodes */}
              {curve.points.map((pt, idx) => {
                const pos = toChartPos(pt.tempC, pt.dutyPct);
                return (
                  <g
                    key={idx}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDraggingPointIdx(idx);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      removePoint(idx);
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r="7"
                      fill="#0D1119"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text
                      x={pos.x}
                      y={pos.y - 11}
                      textAnchor="middle"
                      fill="#CBD5E1"
                      fontSize="9"
                      fontFamily="ui-monospace, monospace"
                    >
                      {pt.tempC}°/{pt.dutyPct}%
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="flex flex-wrap items-center justify-between text-[10px] font-mono-tabular text-slate-400 pt-1 px-1">
              <span>Drag nodes to reshape • Right-click node to remove</span>
              <span className="text-amber-300">
                Live: {currentFanTemp.toFixed(1)}°C → {currentFanDuty.toFixed(0)}% ({currentFanRpm}{' '}
                RPM)
              </span>
            </div>
          </div>

          {/* Hysteresis, Spin-Up Delay, Zero-RPM */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
            <div className="p-2.5 rounded bg-[#08090C] border border-white/[0.06]">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400">Step-Down Hysteresis</span>
                <span className="font-mono-tabular text-zinc-200">{curve.hysteresisC}°C</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={curve.hysteresisC}
                onChange={(e) =>
                  updateFanCurve({ ...curve, hysteresisC: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>

            <div className="p-2.5 rounded bg-[#08090C] border border-white/[0.06]">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400">Spin-Up Delay</span>
                <span className="font-mono-tabular text-zinc-200">{curve.spinUpDelayMs} ms</span>
              </div>
              <input
                type="range"
                min={0}
                max={4000}
                step={100}
                value={curve.spinUpDelayMs}
                onChange={(e) =>
                  updateFanCurve({ ...curve, spinUpDelayMs: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>

            <div className="p-2.5 rounded bg-[#08090C] border border-white/[0.06] space-y-1.5">
              <label className="flex items-center justify-between text-[11px] cursor-pointer">
                <span className="text-zinc-300">Zero-RPM Idle Cutoff</span>
                <input
                  type="checkbox"
                  checked={curve.zeroRpmEnabled}
                  onChange={(e) =>
                    updateFanCurve({ ...curve, zeroRpmEnabled: e.target.checked })
                  }
                />
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={35}
                  max={58}
                  disabled={!curve.zeroRpmEnabled}
                  value={curve.zeroRpmCutoffC}
                  onChange={(e) =>
                    updateFanCurve({ ...curve, zeroRpmCutoffC: Number(e.target.value) })
                  }
                  className="w-full"
                />
                <span className="font-mono-tabular text-[11px] text-red-300 w-10">
                  {curve.zeroRpmCutoffC}°C
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
