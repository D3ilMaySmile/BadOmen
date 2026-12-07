import React, { useRef, useState } from 'react';
import { Eye, EyeOff, Keyboard, Layers, Move } from 'lucide-react';
import type { OsdLayoutMode, OsdWidgetId } from '../types/hal';
import { useBadOmen } from '../state/useBadOmenStore';

export const OsdOverlay: React.FC = () => {
  const { osd, setOsd, telemetry, history, effectiveAccentHex } = useBadOmen();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<OsdWidgetId | null>(null);

  const activeAccent = osd.syncAccentToRgb ? effectiveAccentHex : osd.accentHex;

  const toggleWidget = (id: OsdWidgetId) => {
    setOsd((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)),
    }));
  };

  const applyLayoutPreset = (mode: OsdLayoutMode) => {
    setOsd((prev) => {
      if (mode === 'corner_cards') {
        const positions: Record<OsdWidgetId, [number, number]> = {
          fps_counter: [3, 4],
          frametime_graph: [3, 24],
          cpu_metrics: [72, 4],
          gpu_metrics: [72, 23],
          memory_vram: [72, 42],
          network_ping: [3, 82],
        };
        return {
          ...prev,
          layoutMode: mode,
          widgets: prev.widgets.map((w) => ({
            ...w,
            xPct: positions[w.id][0],
            yPct: positions[w.id][1],
          })),
        };
      }
      return { ...prev, layoutMode: mode };
    });
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingId || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = Math.max(2, Math.min(78, ((e.clientX - rect.left) / rect.width) * 100 - 8));
    const yPct = Math.max(2, Math.min(84, ((e.clientY - rect.top) / rect.height) * 100 - 4));
    setOsd((prev) => ({
      ...prev,
      layoutMode: 'free_drag',
      widgets: prev.widgets.map((w) =>
        w.id === draggingId ? { ...w, xPct: Math.round(xPct), yPct: Math.round(yPct) } : w
      ),
    }));
  };

  const renderWidgetBody = (id: OsdWidgetId) => {
    switch (id) {
      case 'fps_counter':
        return (
          <div className="space-y-0.5">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400">2.5K 180Hz FPS</div>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold" style={{ color: activeAccent }}>
                {telemetry.fps.toFixed(0)}
              </span>
              <span className="text-[10px] text-zinc-300">
                1% {telemetry.fps1Low.toFixed(0)} / 0.1% {telemetry.fps01Low.toFixed(0)}
              </span>
            </div>
          </div>
        );
      case 'frametime_graph':
        return (
          <div className="space-y-1 w-44">
            <div className="flex justify-between text-[10px] text-zinc-400">
              <span>FRAME TIME</span>
              <span className="text-zinc-100">{telemetry.frameTimeMs.toFixed(2)} ms</span>
            </div>
            <svg viewBox="0 0 160 32" className="w-full h-7">
              <path
                d={history
                  .slice(-24)
                  .map((h, i) => {
                    const x = (i / 23) * 160;
                    const y = 30 - Math.min(28, (h.frameTimeMs / 25) * 28);
                    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke={activeAccent}
                strokeWidth="1.8"
              />
            </svg>
          </div>
        );
      case 'cpu_metrics':
        return (
          <div className="flex items-center gap-3 text-[11px]">
            <span className="text-zinc-400">R7 260</span>
            <span className="text-red-400 font-semibold">{telemetry.cpuTempC.toFixed(0)}°C</span>
            <span>{telemetry.cpuPackageW.toFixed(0)}W</span>
            <span>{(telemetry.cpuClocksMhz[0] / 1000).toFixed(1)}GHz</span>
          </div>
        );
      case 'gpu_metrics':
        return (
          <div className="flex items-center gap-3 text-[11px]">
            <span className="text-zinc-400">RTX 5050</span>
            <span className="text-orange-300 font-semibold">{telemetry.gpuTempC.toFixed(0)}°C</span>
            <span>{telemetry.gpuTgpW.toFixed(0)}W</span>
            <span>{telemetry.gpuClockMhz}MHz</span>
          </div>
        );
      case 'memory_vram':
        return (
          <div className="flex items-center gap-3 text-[11px]">
            <span className="text-zinc-400">MEM</span>
            <span>VRAM {(telemetry.vramUsedMb / 1024).toFixed(1)}G</span>
            <span>RAM {(telemetry.ramUsedMb / 1024).toFixed(1)}G</span>
          </div>
        );
      case 'network_ping':
        return (
          <div className="flex items-center gap-3 text-[11px]">
            <span className="text-zinc-400">NET</span>
            <span className="text-red-300">{telemetry.pingMs.toFixed(1)}ms</span>
            <span>±{telemetry.jitterMs.toFixed(1)}ms</span>
            <span>{telemetry.packetLossPct}% loss</span>
          </div>
        );
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#0D0F14] border border-red-500/20 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-red-400" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-100">
              Modular In-Game OSD Overlay Studio
            </h2>
            <p className="text-[11px] text-zinc-400">
              PresentMon ETW + DXGI Overlay Hook • 2.5K 180Hz Stage • Drag widgets or switch compact bar
            </p>
          </div>
        </div>

        <button
          onClick={() => setOsd((p) => ({ ...p, enabled: !p.enabled }))}
          className={`px-3 py-1.5 rounded border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
            osd.enabled
              ? 'bg-red-500/20 border-red-500/50 text-red-200'
              : 'bg-[#08090C] border-white/[0.1] text-zinc-400'
          }`}
        >
          {osd.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          OSD {osd.enabled ? 'ENABLED' : 'HIDDEN'}
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Live Interactive Viewport */}
        <div className="xl:col-span-8 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>Live DirectX / PresentMon 2.5K Viewport Preview (Drag any widget card)</span>
            <span className="font-mono-tabular text-red-300">
              Hotkey: {osd.hotkey} • Opacity {osd.opacityPct}%
            </span>
          </div>

          <div
            ref={stageRef}
            onPointerMove={handleStagePointerMove}
            onPointerUp={() => setDraggingId(null)}
            onPointerLeave={() => setDraggingId(null)}
            className="relative h-[440px] rounded-md border border-white/[0.08] overflow-hidden select-none hud-grid-bg"
            style={{
              background:
                'radial-gradient(circle at 50% 42%, rgba(255,30,60,0.14), rgba(6,7,9,0.98) 72%)',
            }}
          >
            {/* Atmospheric Simulated Game Scene Horizon */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-64 h-64 rounded-full border border-red-500/10 flex items-center justify-center">
                <div className="w-36 h-36 rounded-full border border-red-500/20 flex items-center justify-center text-[10px] font-mono-tabular text-zinc-500">
                  2.5K • 180Hz DX12 STAGE
                </div>
              </div>
            </div>

            {osd.enabled && osd.layoutMode === 'compact_bar' && (
              <div
                className="absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-2 rounded-md border border-red-500/35 flex items-center gap-4 font-mono-tabular text-xs shadow-lg"
                style={{
                  backgroundColor: `rgba(6, 7, 9, ${osd.opacityPct / 100})`,
                  borderColor: `${activeAccent}66`,
                  transform: `scale(${osd.scale})`,
                }}
              >
                <span style={{ color: activeAccent }} className="font-bold">
                  {telemetry.fps.toFixed(0)} FPS
                </span>
                <span>1% {telemetry.fps1Low.toFixed(0)}</span>
                <span className="text-red-300">CPU {telemetry.cpuTempC.toFixed(0)}°C</span>
                <span className="text-orange-300">GPU {telemetry.gpuTempC.toFixed(0)}°C</span>
                <span>{telemetry.pingMs.toFixed(1)}ms</span>
              </div>
            )}

            {osd.enabled &&
              osd.layoutMode !== 'compact_bar' &&
              osd.widgets
                .filter((w) => w.enabled)
                .map((w) => (
                  <div
                    key={w.id}
                    onPointerDown={() => setDraggingId(w.id)}
                    style={{
                      left: `${w.xPct}%`,
                      top: `${w.yPct}%`,
                      backgroundColor: `rgba(6, 7, 9, ${osd.opacityPct / 100})`,
                      borderColor:
                        draggingId === w.id ? activeAccent : 'rgba(255,30,60,0.22)',
                      transform: `scale(${osd.scale})`,
                      transformOrigin: 'top left',
                    }}
                    className="absolute px-3 py-2 rounded border font-mono-tabular shadow-xl cursor-grab active:cursor-grabbing transition-shadow"
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5 text-[9px] text-zinc-500">
                      <span className="flex items-center gap-1">
                        <Move className="w-2.5 h-2.5" /> DRAG
                      </span>
                      <span>
                        {w.xPct}%,{w.yPct}%
                      </span>
                    </div>
                    {renderWidgetBody(w.id)}
                  </div>
                ))}
          </div>
        </div>

        {/* Config Inspector */}
        <div className="xl:col-span-4 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-4 text-xs">
          <div className="space-y-2 border-b border-white/[0.08] pb-3">
            <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold block">
              Layout & Hook Options
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['corner_cards', 'Corner Cards'],
                  ['compact_bar', 'Compact Bar'],
                  ['free_drag', 'Free Drag'],
                ] as Array<[OsdLayoutMode, string]>
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => applyLayoutPreset(mode)}
                  className={`py-1.5 rounded border text-[11px] font-medium cursor-pointer ${
                    osd.layoutMode === mode
                      ? 'bg-red-500/20 border-red-500/50 text-red-200'
                      : 'bg-[#08090C] border-white/[0.08] text-zinc-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-zinc-300 flex items-center gap-1.5">
                <Keyboard className="w-3.5 h-3.5 text-zinc-400" /> Toggle Hotkey
              </span>
              <select
                value={osd.hotkey}
                onChange={(e) => setOsd((p) => ({ ...p, hotkey: e.target.value }))}
                className="px-2 py-1 rounded bg-[#08090C] border border-white/10 font-mono-tabular text-[11px] text-zinc-200"
              >
                <option value="Alt + R">Alt + R</option>
                <option value="Ctrl + Shift + O">Ctrl + Shift + O</option>
                <option value="F10">F10</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 border-b border-white/[0.08] pb-3">
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400">HUD Panel Opacity</span>
                <span className="font-mono-tabular text-zinc-200">{osd.opacityPct}%</span>
              </div>
              <input
                type="range"
                min={25}
                max={100}
                value={osd.opacityPct}
                onChange={(e) =>
                  setOsd((p) => ({ ...p, opacityPct: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400">HUD Scale</span>
                <span className="font-mono-tabular text-zinc-200">{osd.scale.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={osd.scale}
                onChange={(e) => setOsd((p) => ({ ...p, scale: Number(e.target.value) }))}
                className="w-full"
              />
            </div>

            <label className="flex items-center justify-between text-[11px] text-zinc-300 cursor-pointer">
              <span>Sync OSD Accent to Active RGB</span>
              <input
                type="checkbox"
                checked={osd.syncAccentToRgb}
                onChange={(e) =>
                  setOsd((p) => ({ ...p, syncAccentToRgb: e.target.checked }))
                }
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold block">
              Active Telemetry Widgets
            </span>
            {osd.widgets.map((w) => (
              <label
                key={w.id}
                className="flex items-center justify-between p-2 rounded bg-[#08090C] border border-white/[0.06] cursor-pointer"
              >
                <span className="text-zinc-200">{w.label}</span>
                <input
                  type="checkbox"
                  checked={w.enabled}
                  onChange={() => toggleWidget(w.id)}
                />
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
