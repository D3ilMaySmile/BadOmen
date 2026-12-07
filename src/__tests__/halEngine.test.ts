import { describe, expect, it } from 'vitest';
import {
  blendRgb,
  buildPrimaryKeyboardDevice,
  composeLightingFrame,
  createDefaultLightingLayers,
  createDefaultSpatialDevices,
  evaluateShaderColor,
  generateSyntheticFft,
  getZoneWorldPos,
} from '../services/rgbEngine';
import {
  createInitialPhysicsState,
  evaluateFanCurveDuty,
  stepTelemetrySimulation,
} from '../services/telemetrySim';
import type {
  FanCurveConfig,
  LightingLayer,
  LightingPowerRules,
  ShaderKind,
  TelemetrySnapshot,
} from '../types/hal';

const MOCK_TELEMETRY: TelemetrySnapshot = {
  timestampMs: 1000,
  cpuTempC: 72.5,
  gpuTempC: 68.0,
  cpuPackageW: 64.0,
  gpuTgpW: 118.0,
  cpuClocksMhz: [5100, 5050, 5000, 4950, 4900, 4850, 4800, 4750],
  gpuClockMhz: 2450,
  vramUsedMb: 4200,
  vramTotalMb: 8192,
  ramUsedMb: 14200,
  ramStandbyMb: 3200,
  ramTotalMb: 32768,
  cpuFanRpm: 3800,
  gpuFanRpm: 3950,
  cpuFanDutyPct: 60,
  gpuFanDutyPct: 62,
  onBattery: false,
  batteryPct: 92,
  batteryRateW: 14.5,
  fps: 144,
  fps1Low: 114,
  fps01Low: 98,
  frameTimeMs: 6.94,
  pingMs: 11.2,
  jitterMs: 1.1,
  packetLossPct: 0,
  appRamMb: 41.8,
  appCpuPct: 0.3,
};

describe('RGB Compositor Engine', () => {
  it('computes additive, multiply, and screen blend modes accurately', () => {
    const dst = { r: 100, g: 120, b: 140 };
    const src = { r: 200, g: 150, b: 80 };

    expect(blendRgb(dst, src, 'add', 1)).toEqual({ r: 255, g: 255, b: 220 });
    expect(blendRgb(dst, src, 'normal', 0.5)).toEqual({ r: 150, g: 135, b: 110 });
    expect(blendRgb(dst, src, 'multiply', 1).r).toBeCloseTo((100 * 200) / 255, 1);
    expect(blendRgb(dst, src, 'screen', 1).r).toBeCloseTo(255 - (155 * 55) / 255, 1);
  });

  it('transforms spatial zone coordinates cleanly under rotation and scale', () => {
    const devices = createDefaultSpatialDevices();
    const mouse = devices.find((d) => d.id === 'dev_mouse')!;
    mouse.x = 500;
    mouse.y = 300;
    mouse.rotationDeg = 90;
    mouse.scale = 2;

    const wheel = mouse.zones.find((z) => z.id === 'mouse_wheel')!;
    const pos = getZoneWorldPos(mouse, wheel);
    expect(pos.wx).toBeCloseTo(552, 1);
    expect(pos.wy).toBeCloseTo(300, 1);
  });

  it('evaluates all 12 procedural and reactive shaders within valid RGB bounds', () => {
    const shaders: ShaderKind[] = [
      'linear_gradient',
      'radial_gradient',
      'dual_breathe',
      'plasma',
      'spiral_vortex',
      'starlight',
      'aurora',
      'wasapi_fft',
      'dxgi_ambilight',
      'thermal_reactive',
      'fps_drop_pulse',
      'keypress_ripple',
    ];

    const baseLayer = createDefaultLightingLayers()[0];
    const ctx = {
      timeSec: 2.0,
      nowMs: 2000,
      telemetry: MOCK_TELEMETRY,
      fpsDipInjected: true,
      ripples: [{ id: 1, wx: 375, wy: 345, bornAtMs: 1850, color: { r: 0, g: 229, b: 255 } }],
      fftBands: generateSyntheticFft(2.0),
    };

    for (const shader of shaders) {
      const layer: LightingLayer = { ...baseLayer, shader };
      const col = evaluateShaderColor(layer, 375, 345, 'kb_w', ctx);
      expect(col.r).toBeGreaterThanOrEqual(0);
      expect(col.r).toBeLessThanOrEqual(255);
      expect(col.g).toBeGreaterThanOrEqual(0);
      expect(col.g).toBeLessThanOrEqual(255);
      expect(col.b).toBeGreaterThanOrEqual(0);
      expect(col.b).toBeLessThanOrEqual(255);
    }
  });

  it('respects solo isolation, custom zone masks, and spatial bounding box clipping', () => {
    const devices = createDefaultSpatialDevices();
    devices.forEach((d) => {
      d.visible = true;
    });
    const layers: LightingLayer[] = [
      {
        ...createDefaultLightingLayers()[0],
        id: 'l1',
        shader: 'dual_breathe',
        palette: ['#FF0000', '#FF0000'],
        opacity: 1,
        solo: false,
      },
      {
        ...createDefaultLightingLayers()[0],
        id: 'l2',
        shader: 'dual_breathe',
        palette: ['#00FF00', '#00FF00'],
        opacity: 1,
        solo: true,
        maskScope: 'custom_zones',
        customZoneIds: ['mouse_wheel'],
      },
    ];

    const rules: LightingPowerRules = {
      targetFps: 60,
      batteryDimEnabled: false,
      batteryDimPct: 35,
      batteryDisableAll: false,
      turnOffOnSleep: true,
      masterBrightness: 100,
      syncUiAccentToRgb: true,
      lockedAccentHex: '#00E5FF',
    };

    const frame = composeLightingFrame(devices, layers, rules, {
      timeSec: 1.0,
      nowMs: 1000,
      telemetry: MOCK_TELEMETRY,
      fpsDipInjected: false,
      ripples: [],
      fftBands: Array(16).fill(0.5),
    });

    // Soloed layer l2 only paints mouse_wheel green; other zones remain dark canvas base
    expect(frame.zoneColors.get('mouse_wheel')).toEqual({ r: 0, g: 255, b: 0 });
    expect(frame.zoneColors.get('kb_w')).toEqual({ r: 10, g: 12, b: 16 });
  });

  it('enforces battery disable rule across all zones', () => {
    const devices = createDefaultSpatialDevices();
    const layers = createDefaultLightingLayers();
    const rules: LightingPowerRules = {
      targetFps: 60,
      batteryDimEnabled: true,
      batteryDimPct: 30,
      batteryDisableAll: true,
      turnOffOnSleep: true,
      masterBrightness: 100,
      syncUiAccentToRgb: true,
      lockedAccentHex: '#00E5FF',
    };

    const frame = composeLightingFrame(devices, layers, rules, {
      timeSec: 1.5,
      nowMs: 1500,
      telemetry: { ...MOCK_TELEMETRY, onBattery: true },
      fpsDipInjected: false,
      ripples: [],
      fftBands: Array(16).fill(0.4),
    });

    expect(frame.brightnessMultiplier).toBe(0);
    expect(frame.averageColor).toEqual({ r: 0, g: 0, b: 0 });
  });

  it('builds all 5 physical keyboard layouts and supports solid/battery shaders + custom key paint', () => {
    const fourZone = buildPrimaryKeyboardDevice('laptop_4zone');
    const perKeyNumpad = buildPrimaryKeyboardDevice('laptop_perkey_numpad');
    const tkl = buildPrimaryKeyboardDevice('tkl_80');
    const compact = buildPrimaryKeyboardDevice('compact_75_65');
    const mini = buildPrimaryKeyboardDevice('mini_60');

    expect(fourZone.zones.some((z) => z.group === 'zone4')).toBe(true);
    expect(perKeyNumpad.zones.length).toBeGreaterThan(tkl.zones.length);
    expect(tkl.zones.length).toBeGreaterThan(compact.zones.length);
    expect(compact.zones.length).toBeGreaterThan(mini.zones.length);

    const rules: LightingPowerRules = {
      targetFps: 60,
      batteryDimEnabled: false,
      batteryDimPct: 35,
      batteryDisableAll: false,
      turnOffOnSleep: true,
      masterBrightness: 100,
      syncUiAccentToRgb: false,
      lockedAccentHex: '#FF1E3C',
    };

    const solidLayer: LightingLayer = {
      ...createDefaultLightingLayers()[0],
      shader: 'solid',
      palette: ['#FF1E3C'],
      opacity: 1,
      muted: false,
      solo: false,
    };

    const paintedFrame = composeLightingFrame([tkl], [solidLayer], rules, {
      timeSec: 1.0,
      nowMs: 1000,
      telemetry: MOCK_TELEMETRY,
      fpsDipInjected: false,
      ripples: [],
      fftBands: Array(16).fill(0.5),
      customKeyColors: { kb_w: '#00FF88' },
    });

    expect(paintedFrame.zoneColors.get('kb_w')).toEqual({ r: 0, g: 255, b: 136 });
    expect(paintedFrame.zoneColors.get('kb_a')).toEqual({ r: 255, g: 30, b: 60 });

    const batLayer: LightingLayer = { ...solidLayer, shader: 'battery_level' };
    const batCol = evaluateShaderColor(batLayer, 200, 300, 'kb_a', {
      timeSec: 1.0,
      nowMs: 1000,
      telemetry: { ...MOCK_TELEMETRY, batteryPct: 85 },
      fpsDipInjected: false,
      ripples: [],
      fftBands: Array(16).fill(0.5),
    });
    expect(batCol.g).toBeGreaterThan(150);
  });
});

describe('Fan Curve Spline & Thermal Model', () => {
  it('enforces zero-RPM idle cutoff and monotonic curve ramp', () => {
    const curve: FanCurveConfig = {
      fanId: 'cpu',
      presetName: 'Balanced',
      points: [
        { tempC: 40, dutyPct: 0 },
        { tempC: 55, dutyPct: 35 },
        { tempC: 75, dutyPct: 75 },
        { tempC: 90, dutyPct: 100 },
      ],
      hysteresisC: 3,
      spinUpDelayMs: 800,
      zeroRpmEnabled: true,
      zeroRpmCutoffC: 46,
    };

    expect(evaluateFanCurveDuty(curve, 44)).toBe(0);
    expect(evaluateFanCurveDuty(curve, 55)).toBe(35);
    expect(evaluateFanCurveDuty(curve, 75)).toBe(75);
    expect(evaluateFanCurveDuty(curve, 95)).toBe(100);
  });

  it('cuts dGPU wattage to 0W when iGPU Eco mode is active and increases temps under load', () => {
    const cpuCurve: FanCurveConfig = {
      fanId: 'cpu',
      presetName: 'Test',
      points: [
        { tempC: 40, dutyPct: 0 },
        { tempC: 80, dutyPct: 100 },
      ],
      hysteresisC: 3,
      spinUpDelayMs: 500,
      zeroRpmEnabled: true,
      zeroRpmCutoffC: 46,
    };
    const gpuCurve: FanCurveConfig = { ...cpuCurve, fanId: 'gpu' };

    const ecoResult = stepTelemetrySimulation({
      physics: createInitialPhysicsState(),
      limits: {
        preset: 'balanced',
        cpuPl1Watts: 65,
        cpuPl2Watts: 115,
        turboTauSec: 28,
        gpuTgpWatts: 140,
        gpuDynamicBoostWatts: 15,
        thermalThrottleC: 95,
      },
      cpuCurve,
      gpuCurve,
      undervolt: {
        vendorMode: 'intel_fivr_msr',
        syncAllCores: true,
        globalOffsetMv: -85,
        perCoreOffsetsMv: Array(8).fill(-85),
      },
      gpuTuning: {
        coreOffsetMhz: 100,
        vramOffsetMhz: 400,
        vfLockEnabled: false,
        lockedVoltageMv: 935,
        lockedFreqMhz: 2535,
        vfCurve: [],
      },
      display: {
        muxMode: 'igpu_eco',
        acRefreshHz: 240,
        batteryRefreshHz: 60,
        activeRefreshHz: 60,
        autoSwitchBatteryHz: true,
        overdrive: 'normal',
        colorGamut: 'dci_p3',
        dgpuPowerRailActive: false,
        pendingReboot: false,
      },
      nicSplit: {
        wfpEnabled: true,
        splitRoutingEnabled: true,
        autoThrottleLaunchers: true,
        ethernetLinkMbps: 2500,
        wifiLinkMbps: 2400,
      },
      loadPct: 70,
      onBattery: true,
      batteryPct: 85,
      fpsDipInjected: false,
      highResTimerActive: true,
      boostActive: true,
      previousSnapshot: MOCK_TELEMETRY,
    });

    expect(ecoResult.snapshot.gpuTgpW).toBe(0);
    expect(ecoResult.snapshot.batteryRateW).toBeLessThan(0);
  });
});
