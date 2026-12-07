import type {
  DisplayConfig,
  FanCurveConfig,
  GpuTuningConfig,
  NicSplitConfig,
  PowerLimits,
  TelemetrySnapshot,
  UndervoltConfig,
} from '../types/hal';

/**
 * Evaluates fan duty (%) for a given temperature using smooth monotonic Catmull-Rom
 * spline interpolation over control points, respecting Zero-RPM idle cutoff.
 */
export function evaluateFanCurveDuty(curve: FanCurveConfig, tempC: number): number {
  if (curve.zeroRpmEnabled && tempC <= curve.zeroRpmCutoffC) {
    return 0;
  }
  const pts = [...curve.points].sort((a, b) => a.tempC - b.tempC);
  if (pts.length === 0) return 45;
  if (tempC <= pts[0].tempC) return pts[0].dutyPct;
  if (tempC >= pts[pts.length - 1].tempC) return pts[pts.length - 1].dutyPct;

  let i = 0;
  while (i < pts.length - 2 && tempC > pts[i + 1].tempC) {
    i++;
  }

  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[Math.min(pts.length - 1, i + 1)];
  const p3 = pts[Math.min(pts.length - 1, i + 2)];

  const span = Math.max(0.5, p2.tempC - p1.tempC);
  const t = (tempC - p1.tempC) / span;
  const t2 = t * t;
  const t3 = t2 * t;

  const y =
    0.5 *
    (2 * p1.dutyPct +
      (-p0.dutyPct + p2.dutyPct) * t +
      (2 * p0.dutyPct - 5 * p1.dutyPct + 4 * p2.dutyPct - p3.dutyPct) * t2 +
      (-p0.dutyPct + 3 * p1.dutyPct - 3 * p2.dutyPct + p3.dutyPct) * t3);

  return Math.max(0, Math.min(100, Math.round(y * 10) / 10));
}

export interface PhysicsState {
  cpuTempC: number;
  gpuTempC: number;
  cpuFanDutyPct: number;
  gpuFanDutyPct: number;
  tick: number;
  standbyReclaimedOffsetMb: number;
}

export function createInitialPhysicsState(): PhysicsState {
  return {
    cpuTempC: 51.2,
    gpuTempC: 46.5,
    cpuFanDutyPct: 26,
    gpuFanDutyPct: 28,
    tick: 0,
    standbyReclaimedOffsetMb: 0,
  };
}

export interface StepTelemetryParams {
  physics: PhysicsState;
  limits: PowerLimits;
  cpuCurve: FanCurveConfig;
  gpuCurve: FanCurveConfig;
  undervolt: UndervoltConfig;
  gpuTuning: GpuTuningConfig;
  display: DisplayConfig;
  nicSplit: NicSplitConfig;
  loadPct: number;
  onBattery: boolean;
  batteryPct: number;
  fpsDipInjected: boolean;
  highResTimerActive: boolean;
  boostActive: boolean;
  previousSnapshot: TelemetrySnapshot;
}

export function stepTelemetrySimulation(params: StepTelemetryParams): {
  physics: PhysicsState;
  snapshot: TelemetrySnapshot;
} {
  const {
    physics,
    limits,
    cpuCurve,
    gpuCurve,
    undervolt,
    gpuTuning,
    display,
    nicSplit,
    loadPct,
    onBattery,
    batteryPct,
    fpsDipInjected,
    highResTimerActive,
    boostActive,
    previousSnapshot,
  } = params;

  const tick = physics.tick + 1;
  const phase = Math.sin(tick * 0.42);
  const microNoise = Math.cos(tick * 1.13) * 0.45;
  const loadFrac = Math.max(0.05, Math.min(1, loadPct / 100));
  const batteryCap = onBattery ? 0.44 : 1.0;

  // Undervolt drops thermal wattage slightly at the same performance point
  const uvReliefW = Math.max(-6, Math.min(14, -undervolt.globalOffsetMv * 0.08));
  const cpuTargetW =
    11 +
    loadFrac * Math.max(10, limits.cpuPl1Watts - 11) * batteryCap +
    (loadFrac > 0.72 ? (limits.cpuPl2Watts - limits.cpuPl1Watts) * 0.16 * batteryCap : 0) +
    phase * 2.1 -
    uvReliefW * loadFrac;
  const cpuPackageW = Math.max(7.5, Math.min(limits.cpuPl2Watts, cpuTargetW));

  const dgpuActive = display.dgpuPowerRailActive && !(onBattery && display.muxMode === 'igpu_eco');
  const maxGpuW = limits.gpuTgpWatts + limits.gpuDynamicBoostWatts;
  const gpuPackageRaw = dgpuActive
    ? 9 + loadFrac * Math.max(12, maxGpuW - 14) * batteryCap + phase * 3.2
    : 0;
  const gpuTgpW = dgpuActive ? Math.max(6, Math.min(maxGpuW, gpuPackageRaw)) : 0;

  const targetCpuDuty = evaluateFanCurveDuty(cpuCurve, physics.cpuTempC);
  const targetGpuDuty = evaluateFanCurveDuty(gpuCurve, physics.gpuTempC);

  // Respect hysteresis on step-down
  const cpuFanDutyPct =
    targetCpuDuty < physics.cpuFanDutyPct &&
    physics.cpuTempC > previousSnapshot.cpuTempC - cpuCurve.hysteresisC
      ? physics.cpuFanDutyPct * 0.92 + targetCpuDuty * 0.08
      : physics.cpuFanDutyPct * 0.55 + targetCpuDuty * 0.45;

  const gpuFanDutyPct =
    targetGpuDuty < physics.gpuFanDutyPct &&
    physics.gpuTempC > previousSnapshot.gpuTempC - gpuCurve.hysteresisC
      ? physics.gpuFanDutyPct * 0.92 + targetGpuDuty * 0.08
      : physics.gpuFanDutyPct * 0.55 + targetGpuDuty * 0.45;

  const cpuEquilibriumTemp =
    34 + cpuPackageW * 0.57 - cpuFanDutyPct * 0.155 + microNoise;
  const gpuEquilibriumTemp = dgpuActive
    ? 33 + gpuTgpW * 0.35 - gpuFanDutyPct * 0.125 + microNoise
    : 31 + microNoise * 0.5;

  const nextCpuTemp = Math.min(
    limits.thermalThrottleC,
    physics.cpuTempC + (cpuEquilibriumTemp - physics.cpuTempC) * 0.24
  );
  const nextGpuTemp = Math.min(
    87,
    physics.gpuTempC + (gpuEquilibriumTemp - physics.gpuTempC) * 0.24
  );

  const cpuFanRpm = cpuFanDutyPct < 1 ? 0 : Math.round(1450 + cpuFanDutyPct * 40.5);
  const gpuFanRpm = gpuFanDutyPct < 1 ? 0 : Math.round(1520 + gpuFanDutyPct * 41.2);

  const coreBaseClock = 3350 + loadFrac * 1950 + (undervolt.globalOffsetMv < 0 ? 75 : 0);
  const cpuClocksMhz = Array.from({ length: 8 }, (_, idx) =>
    Math.round(Math.max(1800, Math.min(5800, coreBaseClock - idx * 42 + phase * 35)))
  );

  const baseGpuClock = dgpuActive
    ? (gpuTuning.vfLockEnabled
        ? gpuTuning.lockedFreqMhz
        : 1460 + loadFrac * 1080 + gpuTuning.coreOffsetMhz)
    : 400;

  const muxFpsBoost = display.muxMode === 'discrete_only' || display.muxMode === 'advanced_optimus' ? 1.07 : 1.0;
  const boostFactor = (boostActive ? 1.04 : 1.0) * (highResTimerActive ? 1.02 : 1.0);
  const rawFps =
    loadFrac > 0.25
      ? (118 + loadFrac * 44 + gpuTuning.coreOffsetMhz * 0.08) * muxFpsBoost * boostFactor + phase * 6.5
      : display.activeRefreshHz;
  const fps = fpsDipInjected ? Math.max(24, rawFps * 0.34) : Math.max(30, rawFps);
  const frameTimeMs = Math.round((1000 / fps) * 100) / 100;

  const qBoost = nicSplit.wfpEnabled ? 0.58 : 1.0;
  const splitBoost = nicSplit.splitRoutingEnabled ? 0.82 : 1.0;
  const pingMs = Math.round((21.5 * qBoost * splitBoost + Math.abs(phase) * 2.1) * 10) / 10;
  const jitterMs = Math.round((2.6 * qBoost * splitBoost + Math.abs(microNoise) * 0.8) * 10) / 10;

  const standbyBase = Math.max(420, 3840 - physics.standbyReclaimedOffsetMb);
  const ramUsedMb = Math.round(
    Math.max(5200, 8200 + loadFrac * 6800 - (boostActive ? 760 : 0))
  );

  return {
    physics: {
      ...physics,
      tick,
      cpuTempC: nextCpuTemp,
      gpuTempC: nextGpuTemp,
      cpuFanDutyPct,
      gpuFanDutyPct,
    },
    snapshot: {
      timestampMs: Date.now(),
      cpuTempC: Math.round(nextCpuTemp * 10) / 10,
      gpuTempC: Math.round(nextGpuTemp * 10) / 10,
      cpuPackageW: Math.round(cpuPackageW * 10) / 10,
      gpuTgpW: Math.round(gpuTgpW * 10) / 10,
      cpuClocksMhz,
      gpuClockMhz: Math.round(baseGpuClock),
      vramUsedMb: dgpuActive ? Math.round(1420 + loadFrac * 4980) : 512,
      vramTotalMb: 8192,
      ramUsedMb,
      ramStandbyMb: standbyBase,
      ramTotalMb: 24576,
      cpuFanRpm,
      gpuFanRpm,
      cpuFanDutyPct: Math.round(cpuFanDutyPct),
      gpuFanDutyPct: Math.round(gpuFanDutyPct),
      onBattery,
      batteryPct,
      batteryRateW: onBattery
        ? -Math.round((cpuPackageW + gpuTgpW + 11.5) * 10) / 10
        : 16.4,
      fps: Math.round(fps * 10) / 10,
      fps1Low: Math.round(fps * (fpsDipInjected ? 0.54 : 0.79) * 10) / 10,
      fps01Low: Math.round(fps * (fpsDipInjected ? 0.41 : 0.68) * 10) / 10,
      frameTimeMs,
      pingMs,
      jitterMs,
      packetLossPct: nicSplit.wfpEnabled ? 0.0 : 0.4,
      appRamMb: 41.8,
      appCpuPct: 0.3,
    },
  };
}
