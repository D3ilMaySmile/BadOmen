import React, { useState } from 'react';
import {
  Activity,
  Clock,
  Cpu,
  HardDrive,
  Network,
  Power,
  RefreshCw,
  Rocket,
  RotateCcw,
  Trash2,
  Wifi,
} from 'lucide-react';
import type { NicInterface, QosPriority } from '../types/hal';
import { useBadOmen } from '../state/useBadOmenStore';

export const NetworkBoost: React.FC = () => {
  const {
    nicSplit,
    updateNicSplit,
    qosRules,
    updateQosRule,
    boost,
    toggleBoost,
    toggleBoostService,
    toggleHighResTimer,
    purgeStandbyRam,
    cleanShaderCache,
    telemetry,
    history,
  } = useBadOmen();

  const [tab, setTab] = useState<'qos' | 'boost'>('qos');

  const buildPingPath = (vals: number[]) => {
    if (vals.length < 2) return '';
    return vals
      .map((v, i) => {
        const x = (i / (vals.length - 1)) * 520;
        const y = 95 - Math.min(1, v / 50) * 82;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const ramInUsePct = (telemetry.ramUsedMb / telemetry.ramTotalMb) * 100;
  const ramStandbyPct = (telemetry.ramStandbyMb / telemetry.ramTotalMb) * 100;
  const ramFreeMb = Math.max(
    0,
    telemetry.ramTotalMb - telemetry.ramUsedMb - telemetry.ramStandbyMb
  );

  return (
    <div className="space-y-4">
      <div className="bg-[#0D0F14] border border-red-500/20 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-red-400" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-100">
              WFP Network QoS & Reversible Game Booster
            </h2>
            <p className="text-[11px] text-zinc-400">
              Multi-NIC Ethernet/Wi-Fi Split Routing • Reversible Service Suspender • 0.5ms Timer & 24 GB RAM Hygiene
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-[#08090C] p-1 rounded border border-white/[0.08] text-xs">
          <button
            onClick={() => setTab('qos')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              tab === 'qos'
                ? 'bg-red-500/20 text-red-200 border border-red-500/45'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Network QoS & Split NIC
          </button>
          <button
            onClick={() => setTab('boost')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              tab === 'boost'
                ? 'bg-red-500/20 text-red-200 border border-red-500/45'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            System Booster & Memory
          </button>
        </div>
      </div>

      {tab === 'qos' ? (
        <div className="space-y-3">
          {/* Controls + Dual NIC Topology + Ping Graph */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            <div className="xl:col-span-5 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3 text-xs">
              <div className="text-[11px] uppercase tracking-wider font-semibold text-zinc-300 border-b border-white/[0.08] pb-2">
                WFP Packet Shaper & Dual-NIC Routing
              </div>

              <label className="flex items-center justify-between p-2.5 rounded bg-[#08090C] border border-white/[0.07] cursor-pointer">
                <div>
                  <div className="font-medium text-zinc-100">WFP Game Packet Prioritizer</div>
                  <div className="text-[10px] text-zinc-400">
                    Marks active game UDP/TCP sockets DSCP EF (46)
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={nicSplit.wfpEnabled}
                  onChange={(e) =>
                    updateNicSplit({ ...nicSplit, wfpEnabled: e.target.checked })
                  }
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded bg-[#08090C] border border-white/[0.07] cursor-pointer">
                <div>
                  <div className="font-medium text-zinc-100">Dual-NIC Split Routing</div>
                  <div className="text-[10px] text-zinc-400">
                    Pin Games → Ethernet • Downloads/Cloud → Wi-Fi
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={nicSplit.splitRoutingEnabled}
                  onChange={(e) =>
                    updateNicSplit({ ...nicSplit, splitRoutingEnabled: e.target.checked })
                  }
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded bg-[#08090C] border border-white/[0.07] cursor-pointer">
                <div>
                  <div className="font-medium text-zinc-100">Auto-Throttle Updaters</div>
                  <div className="text-[10px] text-zinc-400">
                    Cap Steam/OneDrive/Windows Update while game active
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={nicSplit.autoThrottleLaunchers}
                  onChange={(e) =>
                    updateNicSplit({ ...nicSplit, autoThrottleLaunchers: e.target.checked })
                  }
                />
              </label>

              <div className="grid grid-cols-2 gap-2 font-mono-tabular text-[11px]">
                <div className="p-2 rounded bg-[#08090C] border border-red-500/30">
                  <div className="text-[9px] text-red-400 flex items-center gap-1">
                    <Activity className="w-3 h-3" /> ETHERNET (GbE)
                  </div>
                  <div className="text-zinc-100 font-semibold mt-0.5">
                    Game Latency Lane
                  </div>
                </div>
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.1]">
                  <div className="text-[9px] text-zinc-400 flex items-center gap-1">
                    <Wifi className="w-3 h-3" /> WI-FI 6E / 7
                  </div>
                  <div className="text-zinc-100 font-semibold mt-0.5">
                    Background Offload
                  </div>
                </div>
              </div>
            </div>

            {/* Live Ping / Jitter Graph */}
            <div className="xl:col-span-7 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold uppercase tracking-wider text-zinc-200">
                  Live Latency & Jitter Telemetry
                </span>
                <div className="flex items-center gap-4 font-mono-tabular text-[11px]">
                  <span className="text-red-300">
                    WFP Ping: <strong>{telemetry.pingMs.toFixed(1)} ms</strong>
                  </span>
                  <span className="text-amber-300">
                    Jitter: <strong>{telemetry.jitterMs.toFixed(1)} ms</strong>
                  </span>
                  <span
                    className={
                      telemetry.packetLossPct === 0 ? 'text-emerald-300' : 'text-red-400'
                    }
                  >
                    Loss: <strong>{telemetry.packetLossPct.toFixed(1)}%</strong>
                  </span>
                </div>
              </div>

              <svg
                viewBox="0 0 520 105"
                className="w-full h-36 bg-[#08090C] rounded border border-white/[0.06]"
              >
                <line
                  x1="0"
                  y1="35"
                  x2="520"
                  y2="35"
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="4 4"
                />
                <line
                  x1="0"
                  y1="70"
                  x2="520"
                  y2="70"
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="4 4"
                />
                <path
                  d={buildPingPath(history.map((h) => h.basePingMs))}
                  fill="none"
                  stroke="rgba(161,161,170,0.35)"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
                <path
                  d={buildPingPath(history.map((h) => h.pingMs))}
                  fill="none"
                  stroke="#FF1E3C"
                  strokeWidth="2.4"
                />
              </svg>

              <div className="flex items-center justify-between text-[10px] font-mono-tabular text-zinc-400">
                <span>--- Unshaped Baseline Ping</span>
                <span className="text-red-400">━━ Active WFP Shaped Game Socket</span>
              </div>
            </div>
          </div>

          {/* Process Traffic Table */}
          <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-zinc-200">
                Per-Process Socket Shaper & Interface Binding
              </span>
              <span className="font-mono-tabular text-[11px] text-zinc-400">
                {qosRules.length} Active WFP Callout Rules
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#08090C] text-[10px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-3.5 py-2">Process / Socket</th>
                    <th className="px-3 py-2">Proto</th>
                    <th className="px-3 py-2">Priority Tier</th>
                    <th className="px-3 py-2">NIC Affinity</th>
                    <th className="px-3 py-2 text-right">TX / RX</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {qosRules.map((rule) => (
                    <tr key={rule.exeName} className="hover:bg-white/[0.02]">
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-zinc-100">{rule.label}</div>
                        <div className="text-[10px] font-mono-tabular text-zinc-500">
                          {rule.exeName}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular text-[11px] text-zinc-300">
                        {rule.protocol}
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={rule.priority}
                          onChange={(e) =>
                            updateQosRule({
                              ...rule,
                              priority: e.target.value as QosPriority,
                            })
                          }
                          className="px-2 py-1 rounded bg-[#08090C] border border-white/10 text-[11px] text-zinc-200"
                        >
                          <option value="critical_game">Critical (Game)</option>
                          <option value="realtime_voice">Realtime (Voice)</option>
                          <option value="normal">Normal</option>
                          <option value="throttled">Throttled</option>
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={rule.assignedNic}
                          onChange={(e) =>
                            updateQosRule({
                              ...rule,
                              assignedNic: e.target.value as NicInterface,
                            })
                          }
                          className="px-2 py-1 rounded bg-[#08090C] border border-white/10 text-[11px] text-zinc-200"
                        >
                          <option value="ethernet">Ethernet (GbE)</option>
                          <option value="wifi">Wi-Fi Offload</option>
                          <option value="auto">OS Default</option>
                        </select>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-tabular text-[11px] text-zinc-300">
                        {rule.txKbps} / {rule.rxKbps} KB/s
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Module 6: Reversible System Optimizer & Memory Hygiene */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          {/* Service Suspender */}
          <div className="xl:col-span-7 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
              <div>
                <div className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                  <Rocket className="w-4 h-4 text-red-400" /> Reversible Windows Service Suspender
                </div>
                <p className="text-[11px] text-zinc-400">
                  Snapshots service states before game launch and restores cleanly on exit.
                </p>
              </div>
              <button
                onClick={() => toggleBoost(!boost.boostActive)}
                className={`px-3 py-1.5 rounded font-semibold flex items-center gap-1.5 cursor-pointer border ${
                  boost.boostActive
                    ? 'bg-red-500/25 border-red-500/50 text-red-100'
                    : 'bg-[#171115] border-red-500/45 text-red-200 hover:bg-red-500/20'
                }`}
              >
                {boost.boostActive ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" /> Revert All Services
                  </>
                ) : (
                  <>
                    <Power className="w-3.5 h-3.5" /> Engage Game Boost
                  </>
                )}
              </button>
            </div>

            <div className="space-y-1.5">
              {boost.services.map((svc) => (
                <div
                  key={svc.serviceName}
                  className="flex items-center justify-between p-2.5 rounded bg-[#08090C] border border-white/[0.06]"
                >
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={svc.enabledForBoost}
                      onChange={() => toggleBoostService(svc.serviceName)}
                    />
                    <div>
                      <div className="font-medium text-zinc-100">{svc.displayName}</div>
                      <div className="text-[10px] font-mono-tabular text-zinc-500">
                        {svc.serviceName} • {svc.category} • ~{svc.ramMb} MB
                      </div>
                    </div>
                  </label>
                  <span
                    className={`px-2 py-0.5 rounded font-mono-tabular text-[10px] uppercase font-semibold ${
                      svc.state === 'suspended'
                        ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                        : 'bg-zinc-900 text-zinc-400'
                    }`}
                  >
                    {svc.state}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Memory Hygiene, Timer Resolution, Shader Cleaner */}
          <div className="xl:col-span-5 space-y-3">
            {/* Standby RAM Cleaner */}
            <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-red-400" /> Physical RAM & Standby List
                </span>
                <span className="font-mono-tabular text-[11px] text-emerald-300">
                  +{boost.reclaimedRamMb} MB Reclaimed
                </span>
              </div>

              <div className="h-4 w-full rounded bg-[#08090C] border border-white/10 overflow-hidden flex">
                <div
                  className="bg-red-500/85 h-full"
                  style={{ width: `${ramInUsePct}%` }}
                  title="Active Working Set"
                />
                <div
                  className="bg-amber-400/70 h-full"
                  style={{ width: `${ramStandbyPct}%` }}
                  title="Standby Cache List"
                />
              </div>

              <div className="grid grid-cols-3 gap-2 font-mono-tabular text-[10px] text-zinc-400">
                <div>
                  <span className="text-red-400">■</span> In Use:{' '}
                  {(telemetry.ramUsedMb / 1024).toFixed(1)} GB
                </div>
                <div>
                  <span className="text-amber-300">■</span> Standby:{' '}
                  {(telemetry.ramStandbyMb / 1024).toFixed(1)} GB
                </div>
                <div>
                  <span className="text-zinc-500">■</span> Free:{' '}
                  {(ramFreeMb / 1024).toFixed(1)} GB
                </div>
              </div>

              <button
                onClick={purgeStandbyRam}
                className="w-full py-2 rounded bg-red-500/15 hover:bg-red-500/25 border border-red-500/45 text-red-200 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Purge Standby RAM List
              </button>
            </div>

            {/* 0.5ms High-Res Timer */}
            <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-red-400" /> Windows Timer Resolution
                </span>
                <span className="font-mono-tabular text-red-300 font-semibold">
                  {boost.timerResolutionMs.toFixed(3)} ms
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                Enforces `NtSetTimerResolution(0.5ms)` to reduce frame-time micro-stutter on 180Hz panels.
              </p>
              <button
                onClick={() => toggleHighResTimer(!boost.highResTimerActive)}
                className={`w-full py-2 rounded border font-medium cursor-pointer ${
                  boost.highResTimerActive
                    ? 'bg-red-500/20 border-red-500/50 text-red-200'
                    : 'bg-[#08090C] border-white/[0.1] text-zinc-200 hover:border-red-500/40'
                }`}
              >
                {boost.highResTimerActive
                  ? '0.500ms High-Res Timer LOCKED (Click to Release)'
                  : 'Lock 0.500ms High-Resolution Timer'}
              </button>
            </div>

            {/* Shader Cache & Temp Cleaner */}
            <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-amber-400" /> Shader Cache & Temp
                </span>
                <span className="font-mono-tabular text-zinc-300">
                  {boost.shaderCacheMb} MB Reclaimable
                </span>
              </div>
              <button
                onClick={cleanShaderCache}
                disabled={boost.shaderCacheMb === 0}
                className="w-full py-2 rounded bg-[#08090C] hover:bg-white/[0.06] border border-white/[0.1] text-zinc-200 font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {boost.shaderCacheMb === 0
                  ? 'DXCache / GLCache / Temp Clean'
                  : `Clean DXCache & Temp (${boost.shaderCacheMb} MB)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
