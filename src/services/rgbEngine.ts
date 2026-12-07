import type {
  AmbilightScene,
  BlendMode,
  KeyboardLayoutKind,
  LightingLayer,
  LightingPowerRules,
  RgbColor,
  SpatialDevice,
  SpatialLedZone,
  TelemetrySnapshot,
} from '../types/hal';

export interface RippleEvent {
  id: number;
  wx: number;
  wy: number;
  bornAtMs: number;
  color: RgbColor;
}

export interface CompositorContext {
  timeSec: number;
  nowMs: number;
  telemetry: TelemetrySnapshot;
  fpsDipInjected: boolean;
  ripples: RippleEvent[];
  fftBands: number[];
  customKeyColors?: Record<string, string>;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(num)) return { r: 255, g: 30, b: 60 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(c: RgbColor): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
}

export function samplePalette(palette: string[], t: number): RgbColor {
  if (palette.length === 0) return { r: 255, g: 30, b: 60 };
  if (palette.length === 1) return hexToRgb(palette[0]);
  const wrapped = ((t % 1) + 1) % 1;
  const scaled = wrapped * palette.length;
  const idx0 = Math.floor(scaled) % palette.length;
  const idx1 = (idx0 + 1) % palette.length;
  const frac = scaled - Math.floor(scaled);
  const c0 = hexToRgb(palette[idx0]);
  const c1 = hexToRgb(palette[idx1]);
  return {
    r: c0.r + (c1.r - c0.r) * frac,
    g: c0.g + (c1.g - c0.g) * frac,
    b: c0.b + (c1.b - c0.b) * frac,
  };
}

export function lerpColor(a: RgbColor, b: RgbColor, t: number): RgbColor {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

export function blendRgb(
  dst: RgbColor,
  src: RgbColor,
  mode: BlendMode,
  alpha: number
): RgbColor {
  const a = Math.max(0, Math.min(1, alpha));
  if (a <= 0.001) return dst;

  switch (mode) {
    case 'add':
      return {
        r: Math.min(255, dst.r + src.r * a),
        g: Math.min(255, dst.g + src.g * a),
        b: Math.min(255, dst.b + src.b * a),
      };
    case 'multiply':
      return lerpColor(
        dst,
        {
          r: (dst.r * src.r) / 255,
          g: (dst.g * src.g) / 255,
          b: (dst.b * src.b) / 255,
        },
        a
      );
    case 'screen':
      return lerpColor(
        dst,
        {
          r: 255 - ((255 - dst.r) * (255 - src.r)) / 255,
          g: 255 - ((255 - dst.g) * (255 - src.g)) / 255,
          b: 255 - ((255 - dst.b) * (255 - src.b)) / 255,
        },
        a
      );
    case 'normal':
    default:
      return lerpColor(dst, src, a);
  }
}

export function getZoneWorldPos(
  device: SpatialDevice,
  zone: SpatialLedZone
): { wx: number; wy: number } {
  const rad = (device.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = zone.localX * device.scale;
  const sy = zone.localY * device.scale;
  return {
    wx: device.x + sx * cos - sy * sin,
    wy: device.y + sx * sin + sy * cos,
  };
}

function isInsideEffectBounds(wx: number, wy: number, layer: LightingLayer): boolean {
  if (!layer.bounds.enabled) return true;
  const dx = wx - layer.bounds.x;
  const dy = wy - layer.bounds.y;
  const rad = (-layer.bounds.rotationDeg * Math.PI) / 180;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  return Math.abs(lx) <= layer.bounds.width / 2 && Math.abs(ly) <= layer.bounds.height / 2;
}

function matchesMask(
  device: SpatialDevice,
  zone: SpatialLedZone,
  layer: LightingLayer
): boolean {
  switch (layer.maskScope) {
    case 'laptop_only':
      return device.kind === 'laptop_chassis';
    case 'peripherals_only':
      return device.kind !== 'laptop_chassis';
    case 'custom_zones':
      return layer.customZoneIds.includes(zone.id);
    case 'all':
    default:
      return true;
  }
}

export function sampleAmbilightColor(
  scene: AmbilightScene,
  nx: number,
  ny: number,
  timeSec: number,
  speed: number
): RgbColor {
  const t = timeSec * speed * 0.4;
  if (scene === 'lava_core') {
    const glow = 0.5 + 0.5 * Math.sin(nx * 5.2 + t * 2.1 + Math.cos(ny * 4.4 - t));
    return lerpColor({ r: 195, g: 24, b: 18 }, { r: 255, g: 168, b: 36 }, glow);
  }
  if (scene === 'arctic_aurora') {
    const wave = 0.5 + 0.5 * Math.sin(nx * 4.1 - t * 1.4 + ny * 2.8);
    return lerpColor({ r: 18, g: 196, b: 255 }, { r: 52, g: 255, b: 175 }, wave);
  }
  const leftHot = Math.max(0, 1 - nx * 1.45);
  const rightCyan = Math.max(0, (nx - 0.35) * 1.45);
  const pulse = 0.78 + 0.22 * Math.sin(t * 2.6 + ny * 3);
  return {
    r: Math.min(255, (leftHot * 255 + (1 - ny) * 40) * pulse),
    g: Math.min(255, (rightCyan * 235 + ny * 35) * pulse),
    b: Math.min(255, (leftHot * 185 + rightCyan * 255 + 35) * pulse),
  };
}

export function generateSyntheticFft(timeSec: number): number[] {
  const beat = Math.pow(0.5 + 0.5 * Math.sin(timeSec * 4.2), 3);
  return Array.from({ length: 16 }, (_, i) => {
    const bassWeight = Math.max(0.15, 1 - i / 15);
    const midSpike = i >= 4 && i <= 10 ? 0.5 + 0.5 * Math.sin(timeSec * 8.5 + i * 0.9) : 0.2;
    const val = Math.min(
      1,
      beat * 0.75 * bassWeight + midSpike * 0.45 + 0.12 * Math.abs(Math.cos(timeSec * 12 + i))
    );
    return Math.round(val * 100) / 100;
  });
}

function hashZoneSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function evaluateShaderColor(
  layer: LightingLayer,
  wx: number,
  wy: number,
  zoneId: string,
  ctx: CompositorContext
): RgbColor {
  const centerX = layer.bounds.enabled ? layer.bounds.x : 480;
  const centerY = layer.bounds.enabled ? layer.bounds.y : 310;
  const nx = wx / 1000;
  const ny = wy / 620;
  const t = ctx.timeSec * layer.speed;
  const sc = Math.max(0.2, layer.scale);

  switch (layer.shader) {
    case 'solid':
      return hexToRgb(layer.palette[0] ?? '#FF1E3C');
    case 'linear_gradient': {
      const rad = (layer.angleDeg * Math.PI) / 180;
      const proj = ((nx - 0.5) * Math.cos(rad) + (ny - 0.5) * Math.sin(rad)) * sc;
      return samplePalette(layer.palette, proj + t * 0.22);
    }
    case 'radial_gradient': {
      const dist = Math.hypot((wx - centerX) / 420, (wy - centerY) / 420) * sc;
      return samplePalette(layer.palette, dist - t * 0.28);
    }
    case 'dual_breathe': {
      const wave = 0.5 + 0.5 * Math.sin(t * 2.1 + (nx + ny) * 0.8 * sc);
      const c0 = hexToRgb(layer.palette[0] ?? '#FF1E3C');
      const c1 = hexToRgb(layer.palette[1] ?? '#1E080E');
      return lerpColor(c0, c1, wave);
    }
    case 'plasma': {
      const v1 = Math.sin(nx * 6.0 * sc + t * 1.4);
      const v2 = Math.sin(ny * 5.2 * sc - t * 1.1);
      const v3 = Math.sin((nx + ny) * 4.5 * sc + t * 0.9);
      return samplePalette(layer.palette, (v1 + v2 + v3 + 3) / 6);
    }
    case 'spiral_vortex': {
      const dx = wx - centerX;
      const dy = wy - centerY;
      const angle = Math.atan2(dy, dx) / (Math.PI * 2);
      const dist = Math.hypot(dx, dy) / 380;
      return samplePalette(layer.palette, angle * 2 + dist * sc - t * 0.35);
    }
    case 'starlight': {
      const seed = hashZoneSeed(zoneId);
      const twinkle = Math.pow(
        Math.max(0, Math.sin(t * (1.8 + seed * 3.1) + seed * 24)),
        6
      );
      const base = hexToRgb(layer.palette[0] ?? '#140307');
      const spark = samplePalette(
        layer.palette.slice(1).length ? layer.palette.slice(1) : ['#FFFFFF'],
        seed
      );
      return lerpColor({ r: base.r * 0.25, g: base.g * 0.25, b: base.b * 0.25 }, spark, twinkle);
    }
    case 'aurora': {
      const curtain =
        0.5 +
        0.5 *
          Math.sin(nx * 5.0 * sc + Math.sin(ny * 3.0 + t * 0.8) * 1.5 - t * 0.65);
      return samplePalette(layer.palette, curtain * 0.85 + ny * 0.15);
    }
    case 'wasapi_fft': {
      const bandIdx = Math.max(0, Math.min(15, Math.floor(nx * 16)));
      const level = ctx.fftBands[bandIdx] ?? 0.3;
      const verticalPos = 1 - Math.max(0, Math.min(1, ny));
      if (verticalPos <= level) {
        return samplePalette(layer.palette, verticalPos * 0.85 + bandIdx * 0.04);
      }
      return { r: 16, g: 12, b: 14 };
    }
    case 'dxgi_ambilight':
      return sampleAmbilightColor(layer.ambilightScene, nx, ny, ctx.timeSec, layer.speed);
    case 'thermal_reactive': {
      const maxTemp = Math.max(ctx.telemetry.cpuTempC, ctx.telemetry.gpuTempC);
      const norm = Math.max(0, Math.min(1, (maxTemp - 42) / 50));
      const cool: RgbColor = { r: 165, g: 18, b: 36 };
      const warm: RgbColor = { r: 255, g: 94, b: 26 };
      const hot: RgbColor = { r: 255, g: 24, b: 48 };
      if (norm < 0.55) {
        return lerpColor(cool, warm, norm / 0.55);
      }
      const pulse = maxTemp > 84 ? 0.72 + 0.28 * Math.sin(t * 7) : 1;
      const base = lerpColor(warm, hot, (norm - 0.55) / 0.45);
      return { r: base.r * pulse, g: base.g * pulse, b: base.b * pulse };
    }
    case 'fps_drop_pulse': {
      const dip = ctx.fpsDipInjected || ctx.telemetry.fps < 58;
      if (!dip) {
        return { r: 220, g: 24, b: 50 };
      }
      const strobe = 0.35 + 0.65 * Math.abs(Math.sin(ctx.timeSec * 12));
      return { r: 255 * strobe, g: 28 * strobe, b: 48 * strobe };
    }
    case 'battery_level': {
      const pct = Math.max(0, Math.min(100, ctx.telemetry.batteryPct)) / 100;
      const zoneNormX = Math.max(0, Math.min(1, (wx - 120) / 760));
      if (zoneNormX <= pct) {
        if (pct > 0.55) return { r: 34, g: 197, b: 94 };
        if (pct > 0.25) return { r: 245, g: 158, b: 11 };
        return { r: 255, g: 30, b: 60 };
      }
      return { r: 20, g: 14, b: 18 };
    }
    case 'keypress_ripple': {
      let acc: RgbColor = { r: 24, g: 8, b: 12 };
      for (const ripple of ctx.ripples) {
        const ageSec = (ctx.nowMs - ripple.bornAtMs) / 1000;
        if (ageSec < 0 || ageSec > 1.35) continue;
        const radius = ageSec * 360 * layer.speed;
        const dist = Math.hypot(wx - ripple.wx, wy - ripple.wy);
        const ring = Math.exp(-Math.pow((dist - radius) / 38, 2)) * (1 - ageSec / 1.35);
        acc = {
          r: Math.min(255, acc.r + ripple.color.r * ring),
          g: Math.min(255, acc.g + ripple.color.g * ring),
          b: Math.min(255, acc.b + ripple.color.b * ring),
        };
      }
      return acc;
    }
    default:
      return { r: 255, g: 30, b: 60 };
  }
}

export interface CompositorFrameResult {
  zoneColors: Map<string, RgbColor>;
  averageColor: RgbColor;
  brightnessMultiplier: number;
  activeLedCount: number;
}

export function composeLightingFrame(
  devices: SpatialDevice[],
  layers: LightingLayer[],
  powerRules: LightingPowerRules,
  ctx: CompositorContext
): CompositorFrameResult {
  const zoneColors = new Map<string, RgbColor>();

  let brightnessMultiplier = powerRules.masterBrightness / 100;
  if (ctx.telemetry.onBattery) {
    if (powerRules.batteryDisableAll) {
      brightnessMultiplier = 0;
    } else if (powerRules.batteryDimEnabled) {
      brightnessMultiplier *= powerRules.batteryDimPct / 100;
    }
  }

  const anySolo = layers.some((l) => l.solo && !l.muted);
  const activeLayers = layers.filter((l) => {
    if (l.muted) return false;
    if (anySolo && !l.solo) return false;
    return true;
  });

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (const device of devices) {
    if (!device.visible) continue;
    for (const zone of device.zones) {
      let col: RgbColor = { r: 10, g: 12, b: 16 };
      const { wx, wy } = getZoneWorldPos(device, zone);

      for (const layer of activeLayers) {
        if (!matchesMask(device, zone, layer)) continue;
        if (!isInsideEffectBounds(wx, wy, layer)) continue;
        const sample = evaluateShaderColor(layer, wx, wy, zone.id, ctx);
        col = blendRgb(col, sample, layer.blendMode, layer.opacity);
      }

      // Custom painted key override
      const paintedHex = ctx.customKeyColors?.[zone.id];
      if (paintedHex) {
        col = hexToRgb(paintedHex);
      }

      const finalCol: RgbColor = {
        r: Math.round(col.r * brightnessMultiplier),
        g: Math.round(col.g * brightnessMultiplier),
        b: Math.round(col.b * brightnessMultiplier),
      };

      zoneColors.set(zone.id, finalCol);
      sumR += finalCol.r;
      sumG += finalCol.g;
      sumB += finalCol.b;
      count++;
    }
  }

  const averageColor: RgbColor =
    count > 0
      ? {
          r: Math.round(sumR / count),
          g: Math.round(sumG / count),
          b: Math.round(sumB / count),
        }
      : { r: 255, g: 30, b: 60 };

  return {
    zoneColors,
    averageColor,
    brightnessMultiplier,
    activeLedCount: count,
  };
}

type KeyDef = { id: string; label: string; w: number; code?: string };

function buildAnsiRows(): Array<{ y: number; keys: KeyDef[] }> {
  return [
    {
      y: -84,
      keys: [
        { id: 'esc', label: 'ESC', w: 22, code: 'Escape' },
        { id: 'f1', label: 'F1', w: 21, code: 'F1' },
        { id: 'f2', label: 'F2', w: 21, code: 'F2' },
        { id: 'f3', label: 'F3', w: 21, code: 'F3' },
        { id: 'f4', label: 'F4', w: 21, code: 'F4' },
        { id: 'f5', label: 'F5', w: 21, code: 'F5' },
        { id: 'f6', label: 'F6', w: 21, code: 'F6' },
        { id: 'f7', label: 'F7', w: 21, code: 'F7' },
        { id: 'f8', label: 'F8', w: 21, code: 'F8' },
        { id: 'f9', label: 'F9', w: 21, code: 'F9' },
        { id: 'f10', label: 'F10', w: 21, code: 'F10' },
        { id: 'f11', label: 'F11', w: 21, code: 'F11' },
        { id: 'f12', label: 'F12', w: 21, code: 'F12' },
        { id: 'del', label: 'DEL', w: 26, code: 'Delete' },
      ],
    },
    {
      y: -54,
      keys: [
        { id: 'tilde', label: '`', w: 21, code: 'Backquote' },
        { id: '1', label: '1', w: 21, code: 'Digit1' },
        { id: '2', label: '2', w: 21, code: 'Digit2' },
        { id: '3', label: '3', w: 21, code: 'Digit3' },
        { id: '4', label: '4', w: 21, code: 'Digit4' },
        { id: '5', label: '5', w: 21, code: 'Digit5' },
        { id: '6', label: '6', w: 21, code: 'Digit6' },
        { id: '7', label: '7', w: 21, code: 'Digit7' },
        { id: '8', label: '8', w: 21, code: 'Digit8' },
        { id: '9', label: '9', w: 21, code: 'Digit9' },
        { id: '0', label: '0', w: 21, code: 'Digit0' },
        { id: 'minus', label: '-', w: 21, code: 'Minus' },
        { id: 'eq', label: '=', w: 21, code: 'Equal' },
        { id: 'bksp', label: 'BKSP', w: 42, code: 'Backspace' },
      ],
    },
    {
      y: -24,
      keys: [
        { id: 'tab', label: 'TAB', w: 32, code: 'Tab' },
        { id: 'q', label: 'Q', w: 21, code: 'KeyQ' },
        { id: 'w', label: 'W', w: 21, code: 'KeyW' },
        { id: 'e', label: 'E', w: 21, code: 'KeyE' },
        { id: 'r', label: 'R', w: 21, code: 'KeyR' },
        { id: 't', label: 'T', w: 21, code: 'KeyT' },
        { id: 'y', label: 'Y', w: 21, code: 'KeyY' },
        { id: 'u', label: 'U', w: 21, code: 'KeyU' },
        { id: 'i', label: 'I', w: 21, code: 'KeyI' },
        { id: 'o', label: 'O', w: 21, code: 'KeyO' },
        { id: 'p', label: 'P', w: 21, code: 'KeyP' },
        { id: 'lb', label: '[', w: 21, code: 'BracketLeft' },
        { id: 'rb', label: ']', w: 21, code: 'BracketRight' },
        { id: 'bslash', label: '\\', w: 31, code: 'Backslash' },
      ],
    },
    {
      y: 6,
      keys: [
        { id: 'caps', label: 'CAPS', w: 38, code: 'CapsLock' },
        { id: 'a', label: 'A', w: 21, code: 'KeyA' },
        { id: 's', label: 'S', w: 21, code: 'KeyS' },
        { id: 'd', label: 'D', w: 21, code: 'KeyD' },
        { id: 'f', label: 'F', w: 21, code: 'KeyF' },
        { id: 'g', label: 'G', w: 21, code: 'KeyG' },
        { id: 'h', label: 'H', w: 21, code: 'KeyH' },
        { id: 'j', label: 'J', w: 21, code: 'KeyJ' },
        { id: 'k', label: 'K', w: 21, code: 'KeyK' },
        { id: 'l', label: 'L', w: 21, code: 'KeyL' },
        { id: 'semi', label: ';', w: 21, code: 'Semicolon' },
        { id: 'quot', label: "'", w: 21, code: 'Quote' },
        { id: 'enter', label: 'ENTER', w: 46, code: 'Enter' },
      ],
    },
    {
      y: 36,
      keys: [
        { id: 'lshift', label: 'SHIFT', w: 49, code: 'ShiftLeft' },
        { id: 'z', label: 'Z', w: 21, code: 'KeyZ' },
        { id: 'x', label: 'X', w: 21, code: 'KeyX' },
        { id: 'c', label: 'C', w: 21, code: 'KeyC' },
        { id: 'v', label: 'V', w: 21, code: 'KeyV' },
        { id: 'b', label: 'B', w: 21, code: 'KeyB' },
        { id: 'n', label: 'N', w: 21, code: 'KeyN' },
        { id: 'm', label: 'M', w: 21, code: 'KeyM' },
        { id: 'comma', label: ',', w: 21, code: 'Comma' },
        { id: 'dot', label: '.', w: 21, code: 'Period' },
        { id: 'slash', label: '/', w: 21, code: 'Slash' },
        { id: 'rshift', label: 'SHIFT', w: 56, code: 'ShiftRight' },
      ],
    },
    {
      y: 66,
      keys: [
        { id: 'lctrl', label: 'CTRL', w: 28, code: 'ControlLeft' },
        { id: 'win', label: 'WIN', w: 24, code: 'MetaLeft' },
        { id: 'lalt', label: 'ALT', w: 24, code: 'AltLeft' },
        { id: 'space', label: 'SPACE', w: 128, code: 'Space' },
        { id: 'ralt', label: 'ALT', w: 24, code: 'AltRight' },
        { id: 'fn', label: 'FN', w: 24 },
        { id: 'left', label: '◀', w: 21, code: 'ArrowLeft' },
        { id: 'down', label: '▼', w: 21, code: 'ArrowDown' },
        { id: 'up', label: '▲', w: 21, code: 'ArrowUp' },
        { id: 'right', label: '▶', w: 21, code: 'ArrowRight' },
      ],
    },
  ];
}

function layoutRowsToZones(rows: Array<{ y: number; keys: KeyDef[] }>, xShift = 0): SpatialLedZone[] {
  const zones: SpatialLedZone[] = [];
  for (const row of rows) {
    const gap = 4;
    const totalW = row.keys.reduce((acc, k) => acc + k.w, 0) + (row.keys.length - 1) * gap;
    let cursorX = -totalW / 2 + xShift;
    for (const key of row.keys) {
      zones.push({
        id: `kb_${key.id}`,
        label: key.label,
        localX: cursorX + key.w / 2,
        localY: row.y,
        w: key.w,
        h: 24,
        group: 'key',
        keyCode: key.code,
      });
      cursorX += key.w + gap;
    }
  }
  return zones;
}

/**
 * Builds the primary keyboard spatial device for any of the 5 physical keyboard layouts.
 */
export function buildPrimaryKeyboardDevice(layout: KeyboardLayoutKind): SpatialDevice {
  const baseCenter = { x: 460, y: 270 };

  if (layout === 'laptop_4zone') {
    const zones: SpatialLedZone[] = [
      { id: 'z4_left', label: 'ZONE 1 • WASD / LEFT', localX: -165, localY: -10, w: 102, h: 138, group: 'zone4' },
      { id: 'z4_mid', label: 'ZONE 2 • CENTER', localX: -55, localY: -10, w: 102, h: 138, group: 'zone4' },
      { id: 'z4_right', label: 'ZONE 3 • RIGHT', localX: 55, localY: -10, w: 102, h: 138, group: 'zone4' },
      { id: 'z4_num', label: 'ZONE 4 • ARROWS / NUM', localX: 165, localY: -10, w: 102, h: 138, group: 'zone4' },
      ...Array.from({ length: 12 }, (_, i) => ({
        id: `lightbar_${i}`,
        label: `Bar ${i + 1}`,
        localX: -165 + i * 30,
        localY: 124,
        w: 26,
        h: 9,
        group: 'lightbar' as const,
      })),
      { id: 'lid_omen_logo', label: 'OMEN Lid Emblem', localX: 0, localY: -116, w: 28, h: 28, group: 'logo' },
    ];
    return {
      id: 'dev_laptop',
      name: 'Laptop 4-Zone RGB Keyboard',
      kind: 'laptop_chassis',
      protocol: 'HP OMEN 4-Zone HID / WMI',
      visible: true,
      x: baseCenter.x,
      y: baseCenter.y,
      width: 480,
      height: 295,
      scale: 1.12,
      rotationDeg: 0,
      zones,
    };
  }

  if (layout === 'laptop_perkey_numpad') {
    const ansi = layoutRowsToZones(buildAnsiRows(), -62);
    const numRows: Array<{ y: number; keys: KeyDef[] }> = [
      { y: -84, keys: [{ id: 'home', label: 'HOME', w: 24 }, { id: 'end', label: 'END', w: 24 }, { id: 'pgup', label: 'PGUP', w: 24 }, { id: 'pgdn', label: 'PGDN', w: 24 }] },
      { y: -54, keys: [{ id: 'numlk', label: 'NUM', w: 24 }, { id: 'num_div', label: '/', w: 24 }, { id: 'num_mul', label: '*', w: 24 }, { id: 'num_sub', label: '-', w: 24 }] },
      { y: -24, keys: [{ id: 'num7', label: '7', w: 24 }, { id: 'num8', label: '8', w: 24 }, { id: 'num9', label: '9', w: 24 }, { id: 'num_plus', label: '+', w: 24 }] },
      { y: 6, keys: [{ id: 'num4', label: '4', w: 24 }, { id: 'num5', label: '5', w: 24 }, { id: 'num6', label: '6', w: 24 }, { id: 'num_ent1', label: 'ENT', w: 24 }] },
      { y: 36, keys: [{ id: 'num1', label: '1', w: 24 }, { id: 'num2', label: '2', w: 24 }, { id: 'num3', label: '3', w: 24 }, { id: 'num_ent2', label: 'ENT', w: 24 }] },
      { y: 66, keys: [{ id: 'num0', label: '0', w: 52 }, { id: 'num_dot', label: '.', w: 24 }, { id: 'num_fn', label: 'OMEN', w: 24 }] },
    ];
    const numpadZones: SpatialLedZone[] = [];
    for (const r of numRows) {
      let cx = 148;
      for (const k of r.keys) {
        numpadZones.push({
          id: `kb_${k.id}`,
          label: k.label,
          localX: cx + k.w / 2,
          localY: r.y,
          w: k.w,
          h: 24,
          group: 'key',
        });
        cx += k.w + 4;
      }
    }
    const bar: SpatialLedZone[] = Array.from({ length: 12 }, (_, i) => ({
      id: `lightbar_${i}`,
      label: `Bar ${i + 1}`,
      localX: -195 + i * 35,
      localY: 124,
      w: 30,
      h: 9,
      group: 'lightbar',
    }));
    const logo: SpatialLedZone = {
      id: 'lid_omen_logo',
      label: 'OMEN Lid Emblem',
      localX: 0,
      localY: -118,
      w: 26,
      h: 26,
      group: 'logo',
    };
    return {
      id: 'dev_laptop',
      name: 'HyperX OMEN 15 Per-Key + Numpad',
      kind: 'laptop_chassis',
      protocol: 'LampArray / HP HID / OpenRGB',
      visible: true,
      x: baseCenter.x,
      y: baseCenter.y,
      width: 575,
      height: 295,
      scale: 1.04,
      rotationDeg: 0,
      zones: [...ansi, ...numpadZones, ...bar, logo],
    };
  }

  if (layout === 'tkl_80') {
    const ansi = layoutRowsToZones(buildAnsiRows(), -46);
    const navRows: Array<{ y: number; keys: KeyDef[] }> = [
      { y: -84, keys: [{ id: 'prt', label: 'PRT', w: 22 }, { id: 'scr', label: 'SCR', w: 22 }, { id: 'pau', label: 'PAU', w: 22 }] },
      { y: -54, keys: [{ id: 'ins', label: 'INS', w: 22 }, { id: 'hom', label: 'HOM', w: 22 }, { id: 'pgu', label: 'PGU', w: 22 }] },
      { y: -24, keys: [{ id: 'dlt', label: 'DEL', w: 22 }, { id: 'end', label: 'END', w: 22 }, { id: 'pgd', label: 'PGD', w: 22 }] },
      { y: 36, keys: [{ id: 'tkl_sp1', label: '', w: 22 }, { id: 'tkl_up', label: '▲', w: 22, code: 'ArrowUp' }, { id: 'tkl_sp2', label: '', w: 22 }] },
      { y: 66, keys: [{ id: 'tkl_l', label: '◀', w: 22, code: 'ArrowLeft' }, { id: 'tkl_d', label: '▼', w: 22, code: 'ArrowDown' }, { id: 'tkl_r', label: '▶', w: 22, code: 'ArrowRight' }] },
    ];
    const navZones: SpatialLedZone[] = [];
    for (const r of navRows) {
      let cx = 160;
      for (const k of r.keys) {
        if (k.label) {
          navZones.push({
            id: `kb_${k.id}`,
            label: k.label,
            localX: cx + k.w / 2,
            localY: r.y,
            w: k.w,
            h: 24,
            group: 'key',
            keyCode: k.code,
          });
        }
        cx += k.w + 4;
      }
    }
    return {
      id: 'dev_laptop',
      name: 'TKL (80% Tenkeyless)',
      kind: 'laptop_chassis',
      protocol: 'LampArray / OpenRGB / QMK VIA',
      visible: true,
      x: baseCenter.x,
      y: baseCenter.y,
      width: 530,
      height: 225,
      scale: 1.08,
      rotationDeg: 0,
      zones: [...ansi, ...navZones],
    };
  }

  if (layout === 'compact_75_65') {
    const rows = buildAnsiRows();
    rows[1].keys.push({ id: 'c_home', label: 'HM', w: 22 });
    rows[2].keys.push({ id: 'c_pgup', label: 'PU', w: 22 });
    rows[3].keys.push({ id: 'c_pgdn', label: 'PD', w: 22 });
    rows[4].keys.push({ id: 'c_end', label: 'ED', w: 22 });
    const zones = layoutRowsToZones(rows, 0);
    return {
      id: 'dev_laptop',
      name: '75% / 65% Compact Keyboard',
      kind: 'laptop_chassis',
      protocol: 'LampArray / QMK VIA / OpenRGB',
      visible: true,
      x: baseCenter.x,
      y: baseCenter.y,
      width: 470,
      height: 220,
      scale: 1.12,
      rotationDeg: 0,
      zones,
    };
  }

  // 60% Mini (5 rows, compact bottom modifiers, no F-row)
  const miniRows = buildAnsiRows()
    .slice(1)
    .map((r) => ({ ...r, y: r.y - 12 }));
  miniRows[0].keys[0] = { id: 'esc60', label: 'ESC', w: 21, code: 'Escape' };
  miniRows[4] = {
    y: 54,
    keys: [
      { id: 'lctrl', label: 'CTRL', w: 30, code: 'ControlLeft' },
      { id: 'win', label: 'WIN', w: 28, code: 'MetaLeft' },
      { id: 'lalt', label: 'ALT', w: 28, code: 'AltLeft' },
      { id: 'space', label: 'SPACE', w: 158, code: 'Space' },
      { id: 'ralt', label: 'ALT', w: 28, code: 'AltRight' },
      { id: 'fn', label: 'FN', w: 28 },
      { id: 'menu', label: 'CTX', w: 28 },
      { id: 'rctrl', label: 'CTRL', w: 30, code: 'ControlRight' },
    ],
  };

  return {
    id: 'dev_laptop',
    name: '60% Mini Mechanical',
    kind: 'laptop_chassis',
    protocol: 'QMK VIA / OpenRGB / LampArray',
    visible: true,
    x: baseCenter.x,
    y: baseCenter.y,
    width: 410,
    height: 195,
    scale: 1.18,
    rotationDeg: 0,
    zones: layoutRowsToZones(miniRows, 0),
  };
}

export function createDefaultSpatialDevices(
  layout: KeyboardLayoutKind = 'laptop_perkey_numpad'
): SpatialDevice[] {
  const primary = buildPrimaryKeyboardDevice(layout);

  const mouseZones: SpatialLedZone[] = [
    { id: 'mouse_front_l', label: 'Mouse Front L', localX: -16, localY: -46, w: 14, h: 12, group: 'mouse' },
    { id: 'mouse_front_r', label: 'Mouse Front R', localX: 16, localY: -46, w: 14, h: 12, group: 'mouse' },
    { id: 'mouse_wheel', label: 'Scroll Wheel', localX: 0, localY: -26, w: 10, h: 20, group: 'mouse' },
    { id: 'mouse_palm', label: 'Mouse Emblem', localX: 0, localY: 24, w: 24, h: 24, group: 'mouse' },
  ];

  const stripZones: SpatialLedZone[] = Array.from({ length: 20 }, (_, i) => ({
    id: `strip_${i}`,
    label: `Strip LED ${i + 1}`,
    localX: -209 + i * 22,
    localY: 0,
    w: 17,
    h: 10,
    group: 'strip',
  }));

  return [
    primary,
    {
      id: 'dev_mouse',
      name: 'External Gaming Mouse',
      kind: 'mouse',
      protocol: 'OpenRGB / LampArray',
      visible: false,
      x: 845,
      y: 310,
      width: 82,
      height: 130,
      scale: 1,
      rotationDeg: -8,
      zones: mouseZones,
    },
    {
      id: 'dev_strip',
      name: 'Desk ARGB Light Strip',
      kind: 'light_strip',
      protocol: 'OpenRGB USB-HID',
      visible: false,
      x: 460,
      y: 64,
      width: 465,
      height: 28,
      scale: 1,
      rotationDeg: 0,
      zones: stripZones,
    },
  ];
}

export function createDefaultLightingLayers(): LightingLayer[] {
  return [
    {
      id: 'layer_crimson_base',
      name: 'HyperX Crimson Wave',
      shader: 'linear_gradient',
      blendMode: 'normal',
      opacity: 0.95,
      muted: false,
      solo: false,
      speed: 1.0,
      scale: 1.15,
      angleDeg: 25,
      palette: ['#18050A', '#FF1E3C', '#99081E', '#FF5E1A'],
      maskScope: 'all',
      customZoneIds: [],
      ambilightScene: 'lava_core',
      bounds: {
        enabled: false,
        x: 460,
        y: 270,
        width: 440,
        height: 220,
        rotationDeg: 0,
      },
    },
  ];
}
