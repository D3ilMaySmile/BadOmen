import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  HardDriveUpload,
  Keyboard,
  Mouse,
  Plus,
  Trash2,
} from 'lucide-react';
import type { MacroDefinition, MacroStep } from '../types/hal';
import { useBadOmen } from '../state/useBadOmenStore';

const POLLING_RATES = [125, 500, 1000, 2000, 4000, 8000] as const;

export const PeripheralsStudio: React.FC = () => {
  const { peripherals, setPeripherals, syncPeripheralsOnboard } = useBadOmen();
  const [selectedMacroId, setSelectedMacroId] = useState<string>(
    peripherals.macros[0]?.id ?? ''
  );

  const selectedMacro =
    peripherals.macros.find((m) => m.id === selectedMacroId) ?? peripherals.macros[0];

  const updateMouse = (patch: Partial<typeof peripherals.mouse>) => {
    setPeripherals((prev) => ({
      ...prev,
      mouse: { ...prev.mouse, ...patch, syncStatus: 'dirty' },
    }));
  };

  const updateDpiStage = (idx: number, val: number) => {
    const next = [...peripherals.mouse.dpiStages];
    next[idx] = val;
    updateMouse({ dpiStages: next });
  };

  const updateMacro = (macro: MacroDefinition) => {
    setPeripherals((prev) => ({
      ...prev,
      mouse: { ...prev.mouse, syncStatus: 'dirty' },
      macros: prev.macros.map((m) => (m.id === macro.id ? macro : m)),
    }));
  };

  const addMacroStep = (type: MacroStep['type']) => {
    if (!selectedMacro) return;
    const step: MacroStep =
      type === 'delay_ms'
        ? { id: `st_${Date.now()}`, type: 'delay_ms', delayMs: 15 }
        : { id: `st_${Date.now()}`, type, key: 'KeyF' };
    updateMacro({ ...selectedMacro, steps: [...selectedMacro.steps, step] });
  };

  const createMacro = () => {
    const created: MacroDefinition = {
      id: `macro_${Date.now()}`,
      name: `Custom Macro ${peripherals.macros.length + 1}`,
      repeatMode: 'once',
      steps: [
        { id: `s1_${Date.now()}`, type: 'key_down', key: 'KeyE' },
        { id: `s2_${Date.now()}`, type: 'delay_ms', delayMs: 10 },
        { id: `s3_${Date.now()}`, type: 'key_up', key: 'KeyE' },
      ],
    };
    setPeripherals((prev) => ({
      ...prev,
      macros: [...prev.macros, created],
    }));
    setSelectedMacroId(created.id);
  };

  return (
    <div className="space-y-4">
      {/* Header + Onboard Memory Sync */}
      <div className="bg-[#0D0F14] border border-red-500/20 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Mouse className="w-4 h-4 text-red-400" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-100">
              HyperX Peripheral & Low-Latency Macro Studio
            </h2>
            <p className="text-[11px] text-zinc-400">
              Up to 8000Hz Polling • 5-Stage DPI • Rapid Debounce • Key Remaps & Onboard Flash Sync
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-[#08090C] p-1 rounded border border-white/[0.08] text-[11px]">
            {([1, 2, 3] as const).map((slot) => (
              <button
                key={slot}
                onClick={() => updateMouse({ onboardSlot: slot })}
                className={`px-2 py-1 rounded font-mono-tabular cursor-pointer ${
                  peripherals.mouse.onboardSlot === slot
                    ? 'bg-red-500/20 text-red-200'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Slot {slot}
              </button>
            ))}
          </div>

          <button
            onClick={syncPeripheralsOnboard}
            className="px-3 py-1.5 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-500/45 text-xs font-semibold text-red-200 flex items-center gap-1.5 cursor-pointer"
          >
            {peripherals.mouse.syncStatus === 'synced' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <HardDriveUpload className="w-3.5 h-3.5" />
            )}
            {peripherals.mouse.syncStatus === 'syncing'
              ? 'Writing Onboard Flash...'
              : peripherals.mouse.syncStatus === 'synced'
                ? 'Onboard Memory Synced'
                : 'Sync to Onboard Memory'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Mouse DPI, 8000Hz Polling & Debounce */}
        <div className="xl:col-span-6 bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
            <span className="font-semibold uppercase tracking-wider text-zinc-200">
              HyperX / OMEN Pulse Mouse Sensor & Polling
            </span>
            <span className="font-mono-tabular text-[11px] text-red-300">
              Active Stage {peripherals.mouse.activeStageIndex + 1}:{' '}
              {peripherals.mouse.dpiStages[peripherals.mouse.activeStageIndex]} DPI
            </span>
          </div>

          {/* 5 DPI Stages */}
          <div className="space-y-2">
            {peripherals.mouse.dpiStages.map((dpi, idx) => {
              const active = peripherals.mouse.activeStageIndex === idx;
              return (
                <div
                  key={idx}
                  className={`p-2 rounded border space-y-1 ${
                    active
                      ? 'bg-[#191116] border-red-500/55'
                      : 'bg-[#08090C] border-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-tabular text-[11px]">
                    <button
                      onClick={() => updateMouse({ activeStageIndex: idx })}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          active ? 'bg-red-500' : 'bg-zinc-600'
                        }`}
                      />
                      <span className={active ? 'text-white font-semibold' : 'text-zinc-400'}>
                        STAGE {idx + 1}
                      </span>
                    </button>
                    <span className="text-red-300 font-semibold">{dpi} DPI</span>
                  </div>
                  <input
                    type="range"
                    min={200}
                    max={26000}
                    step={100}
                    value={dpi}
                    onChange={(e) => updateDpiStage(idx, Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              );
            })}
          </div>

          {/* Polling Rate up to 8000Hz */}
          <div className="space-y-2">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-400">USB Polling Rate</span>
              <span className="font-mono-tabular text-red-300">
                {(1000 / peripherals.mouse.pollingRateHz).toFixed(3)} ms interval
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 font-mono-tabular">
              {POLLING_RATES.map((hz) => (
                <button
                  key={hz}
                  onClick={() => updateMouse({ pollingRateHz: hz })}
                  className={`py-1.5 rounded border text-[11px] cursor-pointer ${
                    peripherals.mouse.pollingRateHz === hz
                      ? 'bg-red-500/20 border-red-500/55 text-red-200 font-semibold'
                      : 'bg-[#08090C] border-white/[0.07] text-zinc-400'
                  }`}
                >
                  {hz >= 1000 ? `${hz / 1000}kHz` : `${hz}Hz`}
                </button>
              ))}
            </div>
          </div>

          {/* Debounce & LOD */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-2.5 rounded bg-[#08090C] border border-white/[0.06]">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400">Switch Debounce</span>
                <span className="font-mono-tabular text-zinc-100">
                  {peripherals.mouse.debounceMs} ms
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={16}
                step={1}
                value={peripherals.mouse.debounceMs}
                onChange={(e) => updateMouse({ debounceMs: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div className="p-2.5 rounded bg-[#08090C] border border-white/[0.06] space-y-1.5">
              <div className="text-[11px] text-zinc-400">Lift-Off Distance (LOD)</div>
              <div className="grid grid-cols-3 gap-1">
                {(['low', 'medium', 'high'] as const).map((lod) => (
                  <button
                    key={lod}
                    onClick={() => updateMouse({ liftOffDistance: lod })}
                    className={`py-1 rounded border text-[10px] uppercase cursor-pointer ${
                      peripherals.mouse.liftOffDistance === lod
                        ? 'bg-red-500/20 border-red-500/50 text-red-200'
                        : 'bg-[#12141B] border-white/[0.07] text-zinc-400'
                    }`}
                  >
                    {lod}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Key Remaps & Low-Latency Macro Timeline Studio */}
        <div className="xl:col-span-6 space-y-3">
          {/* Key Remaps */}
          <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
              <span className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                <Keyboard className="w-3.5 h-3.5 text-red-400" /> Hardware Button & Key Remaps
              </span>
            </div>
            <div className="space-y-1.5">
              {peripherals.remaps.map((remap, idx) => (
                <div
                  key={remap.sourceButton}
                  className="grid grid-cols-[1.1fr_0.9fr_1.1fr] gap-2 items-center p-2 rounded bg-[#08090C] border border-white/[0.06]"
                >
                  <span className="font-medium text-zinc-200 truncate">
                    {remap.sourceButton}
                  </span>
                  <select
                    value={remap.actionType}
                    onChange={(e) => {
                      const next = [...peripherals.remaps];
                      next[idx] = {
                        ...remap,
                        actionType: e.target.value as typeof remap.actionType,
                      };
                      setPeripherals((p) => ({
                        ...p,
                        mouse: { ...p.mouse, syncStatus: 'dirty' },
                        remaps: next,
                      }));
                    }}
                    className="px-2 py-1 rounded bg-[#12141B] border border-white/10 text-[11px] text-zinc-200"
                  >
                    <option value="key">Keystroke</option>
                    <option value="macro">Run Macro</option>
                    <option value="dpi_cycle">DPI Cycle</option>
                    <option value="profile_cycle">Profile Cycle</option>
                  </select>
                  <input
                    type="text"
                    value={remap.targetValue}
                    onChange={(e) => {
                      const next = [...peripherals.remaps];
                      next[idx] = { ...remap, targetValue: e.target.value };
                      setPeripherals((p) => ({
                        ...p,
                        mouse: { ...p.mouse, syncStatus: 'dirty' },
                        remaps: next,
                      }));
                    }}
                    className="px-2 py-1 rounded bg-[#12141B] border border-white/10 text-[11px] font-mono-tabular text-red-200"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Macro Timeline Editor */}
          <div className="bg-[#0D0F14] border border-white/[0.08] rounded-lg p-3.5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
              <span className="font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-red-400" /> Low-Latency Macro Timeline
              </span>
              <button
                onClick={createMacro}
                className="px-2 py-1 rounded bg-red-500/20 border border-red-500/45 text-red-200 text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> New Macro
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {peripherals.macros.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setSelectedMacroId(m.id)}
                  className={`px-2.5 py-1 rounded border text-[11px] cursor-pointer ${
                    selectedMacro?.id === m.id
                      ? 'bg-red-500/20 border-red-500/50 text-red-200 font-semibold'
                      : 'bg-[#08090C] border-white/[0.07] text-zinc-400'
                  }`}
                >
                  {m.name} ({m.steps.length})
                </button>
              ))}
            </div>

            {selectedMacro && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={selectedMacro.name}
                    onChange={(e) => updateMacro({ ...selectedMacro, name: e.target.value })}
                    className="px-2.5 py-1.5 rounded bg-[#08090C] border border-white/10 text-zinc-100"
                  />
                  <select
                    value={selectedMacro.repeatMode}
                    onChange={(e) =>
                      updateMacro({
                        ...selectedMacro,
                        repeatMode: e.target.value as MacroDefinition['repeatMode'],
                      })
                    }
                    className="px-2.5 py-1.5 rounded bg-[#08090C] border border-white/10 text-zinc-100"
                  >
                    <option value="once">Play Once</option>
                    <option value="while_held">Repeat While Held</option>
                    <option value="toggle">Toggle Loop</option>
                  </select>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                  {selectedMacro.steps.map((st, idx) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#08090C] border border-white/[0.06] font-mono-tabular text-[11px]"
                    >
                      <span
                        className={
                          st.type === 'delay_ms'
                            ? 'text-amber-300'
                            : st.type === 'key_down'
                              ? 'text-emerald-300'
                              : 'text-red-400'
                        }
                      >
                        {st.type.toUpperCase()}
                      </span>

                      {st.type === 'delay_ms' ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            max={5000}
                            value={st.delayMs ?? 10}
                            onChange={(e) => {
                              const next = [...selectedMacro.steps];
                              next[idx] = { ...st, delayMs: Number(e.target.value) };
                              updateMacro({ ...selectedMacro, steps: next });
                            }}
                            className="w-16 px-1.5 py-0.5 rounded bg-[#12141B] border border-white/10 text-zinc-100"
                          />
                          <span className="text-zinc-400">ms</span>
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={st.key ?? 'KeyF'}
                          onChange={(e) => {
                            const next = [...selectedMacro.steps];
                            next[idx] = { ...st, key: e.target.value };
                            updateMacro({ ...selectedMacro, steps: next });
                          }}
                          className="w-28 px-1.5 py-0.5 rounded bg-[#12141B] border border-white/10 text-zinc-100"
                        />
                      )}

                      <button
                        onClick={() =>
                          updateMacro({
                            ...selectedMacro,
                            steps: selectedMacro.steps.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => addMacroStep('key_down')}
                    className="px-2 py-1 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-[10px] cursor-pointer"
                  >
                    + Key Down
                  </button>
                  <button
                    onClick={() => addMacroStep('delay_ms')}
                    className="px-2 py-1 rounded bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[10px] cursor-pointer"
                  >
                    + Delay (ms)
                  </button>
                  <button
                    onClick={() => addMacroStep('key_up')}
                    className="px-2 py-1 rounded bg-red-500/15 border border-red-500/35 text-red-200 text-[10px] cursor-pointer"
                  >
                    + Key Up
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
