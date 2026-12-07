import React, { useState } from 'react';
import {
  Cpu,
  Flame,
  Gamepad2,
  Layers,
  Monitor,
  Network,
  Play,
  Plus,
  Rocket,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type { GameProfile, MuxMode, PowerPreset } from '../types/hal';
import { useBadOmen } from '../state/useBadOmenStore';

export const GameProfiles: React.FC = () => {
  const {
    profiles,
    addGameProfile,
    deleteGameProfile,
    activeProfileId,
    launchGameProfile,
    exitActiveGame,
    layers,
    powerLimits,
  } = useBadOmen();

  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newExe, setNewExe] = useState('');
  const [newPower, setNewPower] = useState<Exclude<PowerPreset, 'custom'>>('performance');
  const [newMux, setNewMux] = useState<MuxMode>('advanced_optimus');
  const [newHz, setNewHz] = useState<number>(180);
  const [newUv, setNewUv] = useState(-20);
  const [newGpuOc, setNewGpuOc] = useState(120);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newExe.trim()) return;
    const exeNormalized = newExe.trim().endsWith('.exe')
      ? newExe.trim()
      : `${newExe.trim()}.exe`;

    const created: GameProfile = {
      id: `prof_${Date.now()}`,
      title: newTitle.trim(),
      exeName: exeNormalized,
      bannerAccent: '#FF1E3C',
      lastPlayed: 'Just created',
      lightingPresetName: layers[0]?.name ?? 'Current RGB Stack',
      lightingPresetLayers: layers,
      powerPreset: newPower,
      powerLimits: {
        ...powerLimits,
        preset: newPower,
        cpuPl1Watts: newPower === 'eco' ? 25 : newPower === 'balanced' ? 45 : 65,
        gpuTgpWatts: newPower === 'eco' ? 55 : 100,
      },
      gpuCoreOffsetMhz: newGpuOc,
      cpuUndervoltMv: newUv,
      muxMode: newMux,
      targetRefreshHz: newHz,
      qosAutoPrioritize: true,
      engageGameBooster: true,
      enableOsd: true,
    };

    addGameProfile(created);
    setNewTitle('');
    setNewExe('');
    setCreating(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#0D0F14] border border-red-500/20 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Gamepad2 className="w-4 h-4 text-red-400" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-100">
              Unified Game Library & Auto-Profile Watcher
            </h2>
            <p className="text-[11px] text-zinc-400">
              `.exe` foreground watcher links RGB + Ryzen/RTX 5050 Power + 180Hz MUX + QoS + Booster + OSD
            </p>
          </div>
        </div>

        <button
          onClick={() => setCreating(!creating)}
          className="px-3 py-1.5 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-500/45 text-xs font-medium text-red-200 flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Link New Game .EXE
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreate}
          className="bg-[#0D0F14] border border-red-500/45 rounded-lg p-4 space-y-3 text-xs"
        >
          <div className="font-semibold text-zinc-100 uppercase tracking-wider">
            Create Linked Auto-Profile (Snapshots current RGB Layer Stack)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Game Title</label>
              <input
                type="text"
                required
                placeholder="e.g. Apex Legends"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-[#08090C] border border-white/10 text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Executable (.exe)</label>
              <input
                type="text"
                required
                placeholder="e.g. r5apex.exe"
                value={newExe}
                onChange={(e) => setNewExe(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-[#08090C] border border-white/10 text-zinc-100 font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Power Envelope</label>
              <select
                value={newPower}
                onChange={(e) => setNewPower(e.target.value as Exclude<PowerPreset, 'custom'>)}
                className="w-full px-2.5 py-1.5 rounded bg-[#08090C] border border-white/10 text-zinc-100"
              >
                <option value="performance">Performance Max</option>
                <option value="balanced">Balanced</option>
                <option value="eco">Eco Silent</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">MUX Mode</label>
              <select
                value={newMux}
                onChange={(e) => setNewMux(e.target.value as MuxMode)}
                className="w-full px-2 py-1.5 rounded bg-[#08090C] border border-white/10 text-zinc-100"
              >
                <option value="advanced_optimus">Adv. Optimus</option>
                <option value="discrete_only">dGPU Only</option>
                <option value="ms_hybrid">MSHybrid</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">2.5K Refresh Rate</label>
              <select
                value={newHz}
                onChange={(e) => setNewHz(Number(e.target.value))}
                className="w-full px-2 py-1.5 rounded bg-[#08090C] border border-white/10 text-zinc-100"
              >
                <option value={180}>180 Hz (Native 2.5K)</option>
                <option value={120}>120 Hz</option>
                <option value={60}>60 Hz</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Ryzen CO Offset</label>
              <input
                type="number"
                value={newUv}
                onChange={(e) => setNewUv(Number(e.target.value))}
                className="w-full px-2 py-1.5 rounded bg-[#08090C] border border-white/10 text-zinc-100 font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">RTX 5050 Core OC (MHz)</label>
              <input
                type="number"
                value={newGpuOc}
                onChange={(e) => setNewGpuOc(Number(e.target.value))}
                className="w-full px-2 py-1.5 rounded bg-[#08090C] border border-white/10 text-zinc-100 font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="px-3 py-1.5 rounded bg-[#08090C] border border-white/10 text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 rounded bg-red-500/25 border border-red-500/55 text-red-100 font-semibold cursor-pointer"
            >
              Save Linked Profile
            </button>
          </div>
        </form>
      )}

      {/* Profile Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {profiles.map((p) => {
          const active = activeProfileId === p.id;
          return (
            <div
              key={p.id}
              className={`bg-[#0D0F14] rounded-lg border p-4 space-y-3 transition-colors ${
                active ? 'border-red-500/65 bg-[#181014]' : 'border-white/[0.08]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: p.bannerAccent }}
                    />
                    <h3 className="text-sm font-bold text-zinc-100">{p.title}</h3>
                    {active && (
                      <span className="px-1.5 py-0.5 rounded bg-red-500/20 border border-red-500/45 text-[10px] font-mono-tabular text-red-200">
                        FOREGROUND ACTIVE
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-zinc-400">
                    {p.exeName} • Last played {p.lastPlayed}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => (active ? exitActiveGame() : launchGameProfile(p.exeName))}
                    className={`px-2.5 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer border ${
                      active
                        ? 'bg-red-500/25 border-red-500/50 text-red-100'
                        : 'bg-[#171115] border-red-500/40 text-red-200 hover:bg-red-500/20'
                    }`}
                  >
                    {active ? (
                      <>
                        <Square className="w-3 h-3" /> Exit & Revert
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3" /> Simulate Launch
                      </>
                    )}
                  </button>

                  {profiles.length > 1 && !active && (
                    <button
                      onClick={() => deleteGameProfile(p.id)}
                      className="p-1.5 rounded bg-[#08090C] border border-white/[0.08] text-zinc-400 hover:text-red-400 cursor-pointer"
                      title="Delete Profile"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono-tabular">
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.06] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span className="truncate text-zinc-200">{p.lightingPresetName}</span>
                </div>
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.06] flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span className="uppercase text-zinc-200">
                    {p.powerPreset} ({p.powerLimits.cpuPl1Watts}W)
                  </span>
                </div>
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.06] flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span className="text-zinc-200">
                    {p.cpuUndervoltMv} CO / +{p.gpuCoreOffsetMhz}MHz
                  </span>
                </div>
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.06] flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span className="text-zinc-200">
                    {p.muxMode === 'discrete_only' ? 'dGPU' : 'Opt'} • {p.targetRefreshHz}Hz
                  </span>
                </div>
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.06] flex items-center gap-1.5">
                  <Network className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span className="text-zinc-200">
                    QoS: {p.qosAutoPrioritize ? 'Priority' : 'Standard'}
                  </span>
                </div>
                <div className="p-2 rounded bg-[#08090C] border border-white/[0.06] flex items-center gap-1.5">
                  {p.enableOsd ? (
                    <Layers className="w-3.5 h-3.5 text-red-300 shrink-0" />
                  ) : (
                    <Rocket className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  )}
                  <span className="text-zinc-200">
                    {p.engageGameBooster ? 'Boost' : 'NoBoost'} • {p.enableOsd ? 'OSD On' : 'OSD Off'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
