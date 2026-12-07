import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  ChevronDown,
  ChevronRight,
  Eraser,
  Eye,
  EyeOff,
  Keyboard,
  Layers,
  Mic,
  Paintbrush,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Sliders,
  Sparkles,
  Trash2,
  Waves,
  Zap,
} from 'lucide-react';
import type {
  BlendMode,
  KeyboardLayoutKind,
  LightingLayer,
  MaskScope,
  ShaderKind,
  SimpleEffectKind,
} from '../types/hal';
import {
  composeLightingFrame,
  generateSyntheticFft,
  getZoneWorldPos,
  hexToRgb,
  type RippleEvent,
} from '../services/rgbEngine';
import { halBridge, isTauriRuntime } from '../services/halBridge';
import { useBadOmen } from '../state/useBadOmenStore';

const LAYOUT_OPTIONS: Array<{ id: KeyboardLayoutKind; label: string }> = [
  { id: 'laptop_4zone', label: 'Laptop 4-Zone RGB' },
  { id: 'laptop_perkey_numpad', label: 'Laptop Per-Key + Numpad' },
  { id: 'tkl_80', label: 'TKL (80% Tenkeyless)' },
  { id: 'compact_75_65', label: '75% / 65% Compact' },
  { id: 'mini_60', label: '60% Mini' },
];

const SIMPLE_EFFECT_CARDS: Array<{
  id: SimpleEffectKind;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'solid',
    label: 'Solid',
    desc: 'Static clean backlight',
    icon: <Sparkles className="w-4 h-4" />,
  },
  {
    id: 'breathe',
    label: 'Breathe',
    desc: 'Gentle pulsing glow',
    icon: <Waves className="w-4 h-4" />,
  },
  {
    id: 'smooth_wave',
    label: 'Smooth Wave',
    desc: 'Flowing gradient sweep',
    icon: <Waves className="w-4 h-4" />,
  },
  {
    id: 'keypress_ripple',
    label: 'Keypress Ripple',
    desc: 'Shockwave on keystroke',
    icon: <Keyboard className="w-4 h-4" />,
  },
  {
    id: 'wasapi_fft',
    label: 'Audio Reactive',
    desc: 'React to music & sound',
    icon: <Mic className="w-4 h-4" />,
  },
  {
    id: 'battery_level',
    label: 'Battery Indicator',
    desc: 'Charge bar across keys',
    icon: <BatteryCharging className="w-4 h-4" />,
  },
];

const COLOR_SWATCHES = ['#FF1E3C', '#FF5E1A', '#FACC15', '#22C55E', '#38BDF8', '#A855F7', '#FFFFFF'];

const ADVANCED_SHADERS: Array<{ id: ShaderKind; label: string }> = [
  { id: 'solid', label: 'Solid Color' },
  { id: 'linear_gradient', label: 'Linear Gradient' },
  { id: 'radial_gradient', label: 'Radial Gradient' },
  { id: 'dual_breathe', label: 'Dual-Color Breathe' },
  { id: 'plasma', label: 'Plasma Waves' },
  { id: 'spiral_vortex', label: 'Spiral Vortex' },
  { id: 'starlight', label: 'Starlight' },
  { id: 'aurora', label: 'Aurora Curtain' },
  { id: 'wasapi_fft', label: 'Audio FFT Reactive' },
  { id: 'dxgi_ambilight', label: 'DXGI Screen Ambilight' },
  { id: 'thermal_reactive', label: 'CPU/GPU Thermal Map' },
  { id: 'fps_drop_pulse', label: 'FPS Drop Strobe' },
  { id: 'keypress_ripple', label: 'Keypress Ripple' },
  { id: 'battery_level', label: 'Battery Level Bar' },
];

export const LightingStudio: React.FC = () => {
  const {
    devices,
    layers,
    setLayers,
    lightingPowerRules,
    setLightingPowerRules,
    lightingDriverStats,
    setLightingDriverStats,
    setLiveRgbAccentHex,
    micAudioActive,
    setMicAudioActive,
    keyboardLayout,
    setKeyboardLayout,
    lightingPresets,
    activeLightingPresetId,
    selectLightingPreset,
    simpleEffect,
    simplePrimaryColor,
    simpleSecondaryColor,
    simpleSpeed,
    applySimpleEffect,
    isLightingPaused,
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
    advancedOpen,
    toggleAdvancedDrawer,
    telemetry,
    sim,
    effectiveAccentHex,
  } = useBadOmen();

  const [paintColor, setPaintColor] = useState('#FF1E3C');
  const [paintTool, setPaintTool] = useState<'paint' | 'erase'>('paint');
  const [isDraggingPaint, setIsDraggingPaint] = useState(false);
  const [focusedZoneId, setFocusedZoneId] = useState<string | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string>(() => layers[0]?.id ?? '');
  const [probingHw, setProbingHw] = useState(false);

  const ripplesRef = useRef<RippleEvent[]>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const fftRef = useRef<number[]>(Array(16).fill(0.25));
  const zoneRectRefs = useRef<Map<string, SVGRectElement>>(new Map());

  const primaryKeyboard = useMemo(
    () => devices.find((d) => d.id === 'dev_laptop' || d.kind === 'laptop_chassis') ?? devices[0],
    [devices]
  );

  // Latest state ref for smooth zero-allocation 60 FPS loop
  const frameCtxRef = useRef({
    devices,
    layers,
    lightingPowerRules,
    telemetry,
    fpsDipInjected: sim.fpsDipInjected,
    micAudioActive,
    customKeyColors,
    isLightingPaused,
    syncTestSweepActive,
    primaryKeyboard,
    keyboardBackendStatus,
  });

  frameCtxRef.current = {
    devices,
    layers,
    lightingPowerRules,
    telemetry,
    fpsDipInjected: sim.fpsDipInjected,
    micAudioActive,
    customKeyColors,
    isLightingPaused,
    syncTestSweepActive,
    primaryKeyboard,
    keyboardBackendStatus,
  };

  // Keep selectedLayerId valid
  useEffect(() => {
    if (!layers.some((l) => l.id === selectedLayerId) && layers[0]) {
      setSelectedLayerId(layers[0].id);
    }
  }, [layers, selectedLayerId]);

  const spawnRipple = useCallback((wx: number, wy: number, colorHex: string) => {
    ripplesRef.current.push({
      id: Date.now() + Math.random(),
      wx,
      wy,
      color: hexToRgb(colorHex),
      bornAtMs: performance.now(),
    });
    if (ripplesRef.current.length > 16) {
      ripplesRef.current = ripplesRef.current.slice(-16);
    }
  }, []);

  // Physical keypress ripple listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const cur = frameCtxRef.current;
      const kb = cur.primaryKeyboard;
      if (!kb) return;
      const zone = kb.zones.find((z) => z.keyCode === e.code);
      if (zone) {
        const { wx, wy } = getZoneWorldPos(kb, zone);
        spawnRipple(wx, wy, simpleSecondaryColor || '#FFFFFF');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [simpleSecondaryColor, spawnRipple]);

  // Stop mouse dragging outside canvas cleanly
  useEffect(() => {
    const onUp = () => setIsDraggingPaint(false);
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, []);

  // Optional live microphone capture for Audio Reactive mode
  const toggleMicCapture = async () => {
    if (micAudioActive) {
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      analyserRef.current = null;
      setMicAudioActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioCtx = new AudioContext();
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      micStreamRef.current = stream;
      analyserRef.current = analyser;
      setMicAudioActive(true);
    } catch {
      setMicAudioActive(false);
    }
  };

  // Main 30/60 FPS compositor updating DOM SVG fills directly (zero React re-renders per frame)
  useEffect(() => {
    let rafId = 0;
    let lastDrawMs = 0;
    let lastHwPushMs = 0;
    let statsAccumMs = 0;
    let framesInWindow = 0;
    let frameId = 0;
    let pausedTimeSec = performance.now() / 1000;
    const freqData = new Uint8Array(32);

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);
      const s = frameCtxRef.current;
      const minIntervalMs = 1000 / s.lightingPowerRules.targetFps - 1.5;
      if (nowMs - lastDrawMs < minIntervalMs) return;

      const deltaMs = lastDrawMs === 0 ? 16.6 : nowMs - lastDrawMs;
      lastDrawMs = nowMs;
      framesInWindow++;
      statsAccumMs += deltaMs;

      if (!s.isLightingPaused) {
        pausedTimeSec = nowMs / 1000;
      }

      if (s.micAudioActive && analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqData);
        fftRef.current = Array.from({ length: 16 }, (_, i) =>
          Math.min(1, (freqData[i] ?? 0) / 210)
        );
      } else {
        fftRef.current = generateSyntheticFft(pausedTimeSec);
      }

      const comp = composeLightingFrame(s.devices, s.layers, s.lightingPowerRules, {
        timeSec: pausedTimeSec,
        nowMs,
        telemetry: s.telemetry,
        fpsDipInjected: s.fpsDipInjected,
        ripples: ripplesRef.current,
        fftBands: fftRef.current,
        customKeyColors: s.customKeyColors,
      });

      // Apply live colors directly to SVG rects + optional Test Sync sweep overlay
      const kb = s.primaryKeyboard;
      if (kb) {
        const sweepX = ((nowMs % 700) / 700) * kb.width;
        for (const zone of kb.zones) {
          const el = zoneRectRefs.current.get(zone.id);
          if (!el) continue;
          const col = comp.zoneColors.get(zone.id) ?? { r: 24, g: 24, b: 32 };
          if (s.syncTestSweepActive) {
            const dist = Math.abs(zone.localX - sweepX);
            if (dist < 42) {
              el.style.fill = 'rgb(255, 255, 255)';
              el.style.stroke = '#FF1E3C';
              continue;
            }
          }
          el.style.fill = `rgb(${col.r}, ${col.g}, ${col.b})`;
          el.style.stroke =
            zone.id in s.customKeyColors ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.12)';
        }
      }

      frameId++;
      // Push live RGB frame to physical keyboard hardware smoothly at 20-30 FPS
      const hwIntervalMs = s.lightingPowerRules.targetFps === 60 ? 33 : 50;
      if (isTauriRuntime() && nowMs - lastHwPushMs >= hwIntervalMs) {
        lastHwPushMs = nowMs;
        void halBridge
          .pushLightingFrame({
            frameId,
            targetFps: s.lightingPowerRules.targetFps,
            brightnessScale: comp.brightnessMultiplier,
            zones: Array.from(comp.zoneColors.entries()).map(([zoneId, color]) => ({
              zoneId,
              color,
            })),
          })
          .then((res) => {
            if (res?.keyboardBackend && statsAccumMs >= 420) {
              setKeyboardBackendStatus(res.keyboardBackend);
            }
          });
      }

      if (statsAccumMs >= 500) {
        const measuredFps = Math.round((framesInWindow * 1000) / statsAccumMs);
        const frameTimeMs = Math.round((statsAccumMs / framesInWindow) * 10) / 10;
        setLiveRgbAccentHex(
          `#${comp.averageColor.r.toString(16).padStart(2, '0')}${comp.averageColor.g
            .toString(16)
            .padStart(2, '0')}${comp.averageColor.b.toString(16).padStart(2, '0')}`
        );
        setLightingDriverStats({
          measuredFps,
          frameTimeMs,
          activeLedCount: comp.activeLedCount,
          packetsPerSec: isTauriRuntime() ? Math.round(1000 / hwIntervalMs) : measuredFps,
          bytesPerSec: measuredFps * comp.activeLedCount * 3,
          openrgbConnected: s.keyboardBackendStatus.activeBackend === 'open_rgb_sdk',
          wmiActive: s.keyboardBackendStatus.connected,
        });

        statsAccumMs = 0;
        framesInWindow = 0;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [setKeyboardBackendStatus, setLightingDriverStats, setLiveRgbAccentHex]);

  const applyZoneInteraction = (zoneId: string, rightClick = false) => {
    setFocusedZoneId(zoneId);
    if (rightClick || paintTool === 'erase') {
      clearKeyColor(zoneId);
    } else {
      paintKeyColor(zoneId, paintColor);
    }
  };

  // Arrow-key traversal across the visual keyboard canvas
  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!primaryKeyboard || primaryKeyboard.zones.length === 0) return;
    if (
      e.key !== 'ArrowLeft' &&
      e.key !== 'ArrowRight' &&
      e.key !== 'ArrowUp' &&
      e.key !== 'ArrowDown' &&
      e.key !== 'Enter'
    ) {
      return;
    }

    e.preventDefault();
    const zones = primaryKeyboard.zones;
    if (e.key === 'Enter') {
      if (focusedZoneId) {
        if (focusedZoneId in customKeyColors && paintTool === 'paint') {
          clearKeyColor(focusedZoneId);
        } else {
          applyZoneInteraction(focusedZoneId);
        }
      }
      return;
    }

    const current = zones.find((z) => z.id === focusedZoneId) ?? zones[0];
    if (!focusedZoneId) {
      setFocusedZoneId(current.id);
      return;
    }

    const dirX = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const dirY = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;

    let bestZone = current;
    let bestScore = Infinity;

    for (const candidate of zones) {
      if (candidate.id === current.id) continue;
      const dx = candidate.localX - current.localX;
      const dy = candidate.localY - current.localY;
      const dot = dx * dirX + dy * dirY;
      if (dot <= 4) continue;
      const cross = dirX !== 0 ? Math.abs(dy) : Math.abs(dx);
      const score = dot + cross * 2.4;
      if (score < bestScore) {
        bestScore = score;
        bestZone = candidate;
      }
    }
    setFocusedZoneId(bestZone.id);
  };

  const handleRefreshHw = async () => {
    setProbingHw(true);
    await refreshKeyboardBackend();
    setProbingHw(false);
  };

  // Advanced layer helpers
  const activeLayer = layers.find((l) => l.id === selectedLayerId) ?? layers[0];

  const updateLayer = (layerId: string, patch: Partial<LightingLayer>) => {
    setLayers((prev) => prev.map((l) => (l.id === layerId ? { ...l, ...patch } : l)));
  };

  const addLayer = () => {
    const next: LightingLayer = {
      id: `layer_${Date.now()}`,
      name: `Custom Layer ${layers.length + 1}`,
      shader: 'plasma',
      blendMode: 'screen',
      opacity: 0.75,
      muted: false,
      solo: false,
      speed: 1.0,
      scale: 1.1,
      angleDeg: 0,
      palette: ['#120307', '#FF1E3C', '#FF5E1A'],
      maskScope: 'all',
      customZoneIds: [],
      ambilightScene: 'cyber_city',
      bounds: { enabled: false, x: 420, y: 310, width: 420, height: 240, rotationDeg: 0 },
    };
    setLayers((prev) => [...prev, next]);
    setSelectedLayerId(next.id);
  };

  const moveLayer = (layerId: string, dir: -1 | 1) => {
    setLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === layerId);
      if (idx === -1) return prev;
      const swapIdx = idx + dir;
      if (swapIdx < 0 || swapIdx >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
      return copy;
    });
  };

  const removeLayer = (layerId: string) => {
    if (layers.length <= 1) return;
    setLayers((prev) => prev.filter((l) => l.id !== layerId));
  };

  const paintedCount = Object.keys(customKeyColors).length;
  const vbWidth = (primaryKeyboard?.width ?? 440) + 32;
  const vbHeight = (primaryKeyboard?.height ?? 210) + 32;

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-8">
      {/* Top Row: Title, Hardware Status Pill & Layout Dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold text-white tracking-tight">
            Keyboard & RGB Lighting
          </h1>

          {/* Hardware Status Pill */}
          <div
            title={keyboardBackendStatus.hint}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs border ${
              keyboardBackendStatus.connected
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                keyboardBackendStatus.connected ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className="font-medium truncate max-w-[300px]">
              {keyboardBackendStatus.statusLabel}
            </span>
            <button
              onClick={() => void handleRefreshHw()}
              title="Re-scan connected keyboards & Windows Dynamic Lighting"
              className="p-0.5 rounded hover:bg-white/10 text-current cursor-pointer"
              aria-label="Re-scan keyboard lighting hardware"
            >
              <RefreshCw className={`w-3 h-3 ${probingHw ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Physical Keyboard Layout Selector + Pause + Test Sync */}
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 bg-[#161920] border border-white/[0.08] rounded-xl px-3 py-1.5 text-xs">
            <span className="text-zinc-400">Layout</span>
            <select
              value={keyboardLayout}
              onChange={(e) => setKeyboardLayout(e.target.value as KeyboardLayoutKind)}
              className="bg-transparent text-zinc-100 font-medium focus:outline-none cursor-pointer"
              aria-label="Physical Keyboard Layout"
            >
              {LAYOUT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#161920] text-zinc-100">
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <button
            onClick={toggleLightingPaused}
            title="Pause or resume lighting animation (Space)"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#161920] border border-white/[0.08] text-xs text-zinc-300 hover:text-white hover:border-white/[0.18] transition-colors cursor-pointer"
          >
            {isLightingPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{isLightingPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            onClick={() => void runTestKeyboardSync()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-white border transition-colors cursor-pointer"
            style={{
              backgroundColor: `rgba(var(--omen-accent-rgb), 0.16)`,
              borderColor: `rgba(var(--omen-accent-rgb), 0.55)`,
            }}
          >
            <Zap className="w-3.5 h-3.5" style={{ color: effectiveAccentHex }} />
            <span>Test Keyboard Sync</span>
          </button>
        </div>
      </div>

      {/* Sync test result feedback banner (only when tested) */}
      {syncTestResult && (
        <div className="px-4 py-2.5 rounded-xl bg-[#161920] border border-white/[0.08] text-xs text-zinc-300 flex items-center justify-between">
          <span>{syncTestResult.message}</span>
          <span className="text-[11px] font-mono-tabular text-zinc-500">
            {syncTestResult.deviceName}
          </span>
        </div>
      )}

      {/* Visual Physical Keyboard Canvas (Click / Drag to Paint + Arrow Keys) */}
      <div
        tabIndex={0}
        onKeyDown={handleCanvasKeyDown}
        aria-label="Interactive Physical Keyboard Canvas"
        className="calm-card p-5 space-y-3 focus:outline-none focus:ring-1 focus:ring-red-500/50"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-zinc-300">
              {primaryKeyboard?.name ?? 'Keyboard Preview'}
            </span>
            <span className="text-[11px] font-mono-tabular px-2 py-0.5 rounded-full bg-[#0E1014] border border-white/[0.07] text-zinc-400">
              {primaryKeyboard?.zones.length ?? 0} Zones • {lightingDriverStats.measuredFps} FPS
            </span>
            {simpleEffect === 'wasapi_fft' && (
              <button
                onClick={() => void toggleMicCapture()}
                className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full border cursor-pointer ${
                  micAudioActive
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#0E1014] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Mic className="w-3 h-3" />
                {micAudioActive ? 'Live Mic Audio Active' : 'Enable Mic Input'}
              </button>
            )}
          </div>

          {/* Click-to-Paint Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0E1014] border border-white/[0.07] text-xs text-zinc-300 cursor-pointer">
              <Paintbrush className="w-3.5 h-3.5" style={{ color: paintColor }} />
              <span>Paint Key</span>
              <input
                type="color"
                value={paintColor}
                onChange={(e) => {
                  setPaintColor(e.target.value);
                  setPaintTool('paint');
                }}
                className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
              />
            </label>

            <button
              onClick={() => setPaintTool(paintTool === 'paint' ? 'erase' : 'paint')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                paintTool === 'erase'
                  ? 'bg-red-500/15 border-red-500/50 text-red-200'
                  : 'bg-[#0E1014] border-white/[0.07] text-zinc-400 hover:text-white'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>{paintTool === 'erase' ? 'Eraser On' : 'Eraser'}</span>
            </button>

            {paintedCount > 0 && (
              <button
                onClick={clearCustomKeyColors}
                className="px-2.5 py-1.5 rounded-lg bg-[#0E1014] border border-white/[0.07] text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Reset Painted ({paintedCount})
              </button>
            )}
          </div>
        </div>

        {/* Centered Scaled SVG Keyboard Canvas */}
        <div className="w-full flex items-center justify-center rounded-xl bg-[#0E1014] border border-white/[0.06] py-5 px-3 select-none">
          <svg
            viewBox={`-16 -16 ${vbWidth} ${vbHeight}`}
            className="w-full max-w-4xl h-auto max-h-[300px]"
            onContextMenu={(e) => e.preventDefault()}
          >
            {primaryKeyboard && (
              <>
                {/* Chassis Frame */}
                <rect
                  x={-8}
                  y={-8}
                  width={primaryKeyboard.width + 16}
                  height={primaryKeyboard.height + 16}
                  rx={12}
                  fill="#12151C"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth={1.2}
                />

                {primaryKeyboard.zones.map((zone) => {
                  const rx = zone.localX + primaryKeyboard.width / 2 - zone.w / 2;
                  const ry = zone.localY + primaryKeyboard.height / 2 - zone.h / 2;
                  const isFocused = focusedZoneId === zone.id;
                  const showLabel =
                    zone.group !== 'lightbar' &&
                    zone.group !== 'logo' &&
                    zone.w >= 14 &&
                    zone.label.length <= 10;

                  return (
                    <g
                      key={zone.id}
                      className="cursor-pointer"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        setIsDraggingPaint(true);
                        applyZoneInteraction(zone.id, e.button === 2);
                      }}
                      onPointerEnter={() => {
                        if (isDraggingPaint) {
                          applyZoneInteraction(zone.id, false);
                        }
                      }}
                    >
                      <rect
                        ref={(el) => {
                          if (el) zoneRectRefs.current.set(zone.id, el);
                          else zoneRectRefs.current.delete(zone.id);
                        }}
                        x={rx}
                        y={ry}
                        width={zone.w}
                        height={zone.h}
                        rx={zone.group === 'lightbar' ? 4 : 3.5}
                        fill="#222632"
                        stroke="rgba(255,255,255,0.12)"
                        strokeWidth={1}
                      />
                      {isFocused && (
                        <rect
                          x={rx - 2}
                          y={ry - 2}
                          width={zone.w + 4}
                          height={zone.h + 4}
                          rx={5}
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth={1.6}
                          pointerEvents="none"
                        />
                      )}
                      {showLabel && (
                        <text
                          x={rx + zone.w / 2}
                          y={ry + zone.h / 2 + 2.5}
                          textAnchor="middle"
                          fontSize={zone.group === 'zone4' ? 8 : 6.2}
                          fontWeight={600}
                          fill="rgba(255,255,255,0.78)"
                          pointerEvents="none"
                          style={{ textShadow: '0 1px 2px rgba(0,0,0,0.85)' }}
                        >
                          {zone.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </>
            )}
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between text-[11px] text-zinc-500">
          <span>
            Tip: Click or drag keys directly on the keyboard above to paint custom colors.
          </span>
          <span>Arrow Keys move focus • Enter paints key • Space pauses animation</span>
        </div>
      </div>

      {/* Main Beginner Controls: 1-Click Effects + Simple Sliders & Power Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Effects & Saved Presets */}
        <div className="lg:col-span-7 calm-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Effects</h2>
            <span className="text-xs text-zinc-400">1-click animated modes</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {SIMPLE_EFFECT_CARDS.map((card) => {
              const active = simpleEffect === card.id;
              return (
                <button
                  key={card.id}
                  onClick={() => applySimpleEffect(card.id)}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-[#1D212B] border-red-500/60 text-white'
                      : 'bg-[#0E1014] border-white/[0.07] text-zinc-300 hover:border-white/[0.16]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span style={active ? { color: effectiveAccentHex } : undefined}>
                      {card.icon}
                    </span>
                    {active && (
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: effectiveAccentHex }}
                      />
                    )}
                  </div>
                  <div className="text-xs font-semibold">{card.label}</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">{card.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-white/[0.06] space-y-2">
            <div className="text-xs text-zinc-400">Saved Quick Presets (Ctrl+Alt+L to cycle)</div>
            <div className="flex flex-wrap gap-2">
              {lightingPresets.map((preset) => {
                const active = activeLightingPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => selectLightingPreset(preset.id, false)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1D212B] border-red-500/60 text-white font-medium'
                        : 'bg-[#0E1014] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: preset.primaryColor }}
                    />
                    {preset.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Simple Sliders, Color & Laptop Power Rules */}
        <div className="lg:col-span-5 calm-card p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">Brightness, Speed & Color</h2>

          {/* Brightness */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Brightness</span>
              <span className="font-mono-tabular text-zinc-200">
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

          {/* Speed */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Animation Speed</span>
              <span className="font-mono-tabular text-zinc-200">{simpleSpeed.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={3.0}
              step={0.1}
              value={simpleSpeed}
              onChange={(e) =>
                applySimpleEffect(
                  simpleEffect,
                  simplePrimaryColor,
                  simpleSecondaryColor,
                  Number(e.target.value)
                )
              }
              className="w-full cursor-pointer"
            />
          </div>

          {/* Color Pickers & Swatches */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="color"
                  value={simplePrimaryColor}
                  onChange={(e) =>
                    applySimpleEffect(simpleEffect, e.target.value, simpleSecondaryColor, simpleSpeed)
                  }
                  className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer"
                />
                <span>Primary</span>
              </label>

              {simpleEffect !== 'solid' && (
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="color"
                    value={simpleSecondaryColor}
                    onChange={(e) =>
                      applySimpleEffect(simpleEffect, simplePrimaryColor, e.target.value, simpleSpeed)
                    }
                    className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer"
                  />
                  <span>Secondary</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2">
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  onClick={() =>
                    applySimpleEffect(simpleEffect, hex, simpleSecondaryColor, simpleSpeed)
                  }
                  aria-label={`Select color ${hex}`}
                  className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                    simplePrimaryColor.toUpperCase() === hex.toUpperCase()
                      ? 'border-white ring-2 ring-white/30'
                      : 'border-white/20'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {/* Power & Battery Protection Toggles */}
          <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
            <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer">
              <span>Dim Keyboard on Battery ({lightingPowerRules.batteryDimPct}%)</span>
              <input
                type="checkbox"
                checked={lightingPowerRules.batteryDimEnabled}
                onChange={(e) =>
                  setLightingPowerRules((prev) => ({
                    ...prev,
                    batteryDimEnabled: e.target.checked,
                  }))
                }
              />
            </label>

            <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer">
              <span>Turn Off Backlight on Sleep / Display Off</span>
              <input
                type="checkbox"
                checked={lightingPowerRules.turnOffOnSleep}
                onChange={(e) =>
                  setLightingPowerRules((prev) => ({
                    ...prev,
                    turnOffOnSleep: e.target.checked,
                  }))
                }
              />
            </label>
          </div>
        </div>
      </div>

      {/* Progressive Disclosure: Advanced Controls Drawer */}
      <div className="calm-card overflow-hidden">
        <button
          onClick={() => toggleAdvancedDrawer('lighting')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4" style={{ color: effectiveAccentHex }} />
            <span className="text-xs font-semibold text-zinc-200">
              Advanced Controls — Multi-Layer Compositor, Masks & Driver Stats
            </span>
          </div>
          {advancedOpen.lighting ? (
            <ChevronDown className="w-4 h-4 text-zinc-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-zinc-400" />
          )}
        </button>

        {advancedOpen.lighting && (
          <div className="border-t border-white/[0.08] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 bg-[#12151B]">
            {/* Multi-layer stack */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                  <Layers className="w-3.5 h-3.5 text-red-400" /> Layer Stack ({layers.length})
                </span>
                <button
                  onClick={addLayer}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#161920] border border-white/[0.08] text-xs text-zinc-200 hover:border-red-500/40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Layer
                </button>
              </div>

              <div className="space-y-1.5">
                {layers.map((layer) => {
                  const selected = activeLayer?.id === layer.id;
                  return (
                    <div
                      key={layer.id}
                      onClick={() => setSelectedLayerId(layer.id)}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer ${
                        selected
                          ? 'bg-[#1B1F29] border-red-500/50'
                          : 'bg-[#0E1014] border-white/[0.06] hover:border-white/[0.14]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-100 truncate">
                          {layer.name}
                        </div>
                        <div className="text-[10px] text-zinc-500 font-mono-tabular">
                          {layer.shader} • {layer.blendMode} • {Math.round(layer.opacity * 100)}%
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            updateLayer(layer.id, { muted: !layer.muted });
                          }}
                          className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                          title={layer.muted ? 'Unmute layer' : 'Mute layer'}
                        >
                          {layer.muted ? (
                            <EyeOff className="w-3.5 h-3.5 text-red-400" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            moveLayer(layer.id, -1);
                          }}
                          className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            moveLayer(layer.id, 1);
                          }}
                          className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeLayer(layer.id);
                          }}
                          className="p-1 text-zinc-400 hover:text-red-400 cursor-pointer"
                          title="Remove layer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Selected Layer Parameters */}
            {activeLayer && (
              <div className="lg:col-span-4 space-y-3 bg-[#0E1014] p-4 rounded-xl border border-white/[0.06]">
                <div className="text-xs font-semibold text-white">
                  Inspector: {activeLayer.name}
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="text-zinc-400">Shader Algorithm</span>
                  <select
                    value={activeLayer.shader}
                    onChange={(e) =>
                      updateLayer(activeLayer.id, { shader: e.target.value as ShaderKind })
                    }
                    className="w-full bg-[#161920] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                  >
                    {ADVANCED_SHADERS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1 text-xs">
                    <span className="text-zinc-400">Blend Mode</span>
                    <select
                      value={activeLayer.blendMode}
                      onChange={(e) =>
                        updateLayer(activeLayer.id, { blendMode: e.target.value as BlendMode })
                      }
                      className="w-full bg-[#161920] border border-white/[0.08] rounded-lg px-2 py-1.5 text-xs text-zinc-100"
                    >
                      <option value="normal">Normal</option>
                      <option value="add">Add</option>
                      <option value="multiply">Multiply</option>
                      <option value="screen">Screen</option>
                    </select>
                  </label>

                  <label className="block space-y-1 text-xs">
                    <span className="text-zinc-400">Target Scope</span>
                    <select
                      value={activeLayer.maskScope}
                      onChange={(e) =>
                        updateLayer(activeLayer.id, { maskScope: e.target.value as MaskScope })
                      }
                      className="w-full bg-[#161920] border border-white/[0.08] rounded-lg px-2 py-1.5 text-xs text-zinc-100"
                    >
                      <option value="all">All Devices</option>
                      <option value="laptop_only">Laptop Only</option>
                      <option value="peripherals_only">Peripherals Only</option>
                    </select>
                  </label>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Layer Opacity</span>
                    <span className="font-mono-tabular text-zinc-200">
                      {Math.round(activeLayer.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={activeLayer.opacity}
                    onChange={(e) =>
                      updateLayer(activeLayer.id, { opacity: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
              </div>
            )}

            {/* Driver Engine Rules */}
            <div className="lg:col-span-3 space-y-3 bg-[#0E1014] p-4 rounded-xl border border-white/[0.06] text-xs">
              <div className="font-semibold text-white">Engine & Power Caps</div>

              <div className="flex items-center justify-between text-zinc-400">
                <span>Target FPS Cap</span>
                <div className="flex gap-1">
                  {([30, 60] as const).map((fps) => (
                    <button
                      key={fps}
                      onClick={() =>
                        setLightingPowerRules((prev) => ({ ...prev, targetFps: fps }))
                      }
                      className={`px-2 py-0.5 rounded border font-mono-tabular cursor-pointer ${
                        lightingPowerRules.targetFps === fps
                          ? 'bg-red-500/20 border-red-500/60 text-white'
                          : 'bg-[#161920] border-white/[0.08] text-zinc-400'
                      }`}
                    >
                      {fps}Hz
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between text-zinc-300 cursor-pointer">
                <span>Disable RGB on Battery</span>
                <input
                  type="checkbox"
                  checked={lightingPowerRules.batteryDisableAll}
                  onChange={(e) =>
                    setLightingPowerRules((prev) => ({
                      ...prev,
                      batteryDisableAll: e.target.checked,
                    }))
                  }
                />
              </label>

              <label className="flex items-center justify-between text-zinc-300 cursor-pointer">
                <span>Sync App Accent to RGB</span>
                <input
                  type="checkbox"
                  checked={lightingPowerRules.syncUiAccentToRgb}
                  onChange={(e) =>
                    setLightingPowerRules((prev) => ({
                      ...prev,
                      syncUiAccentToRgb: e.target.checked,
                    }))
                  }
                />
              </label>

              <div className="pt-2 border-t border-white/[0.06] space-y-1 text-[11px] font-mono-tabular text-zinc-400">
                <div>Probed: {keyboardBackendStatus.probedBackends.join(', ')}</div>
                <div>Frame time: {lightingDriverStats.frameTimeMs} ms</div>
                <div>Devices synced: {devices.length}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
