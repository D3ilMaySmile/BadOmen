import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Keyboard,
  Monitor,
  Play,
  Search,
  Sparkles,
  Sun,
  Zap,
} from 'lucide-react';
import { useBadOmen } from '../state/useBadOmenStore';

interface CommandItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setActiveModule,
    lightingPresets,
    selectLightingPreset,
    selectPowerPreset,
    adjustBrightness,
    toggleLightingPaused,
    isLightingPaused,
    runTestKeyboardSync,
    boost,
    toggleBoost,
    osd,
    setOsd,
    setMuxMode,
    setCheatSheetOpen,
    effectiveAccentHex,
  } = useBadOmen();

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [commandPaletteOpen]);

  const items = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: 'mode_eco',
        title: 'Switch Power Mode: Eco',
        subtitle: 'Cool & quiet battery-friendly tuning (25W CPU / 55W GPU)',
        category: 'Power',
        shortcut: 'Ctrl+Alt+1',
        icon: <Flame className="w-4 h-4 text-emerald-400" />,
        run: () => selectPowerPreset('eco', true),
      },
      {
        id: 'mode_balanced',
        title: 'Switch Power Mode: Balanced',
        subtitle: 'Adaptive everyday thermals & fan curve (45W CPU / 100W GPU)',
        category: 'Power',
        shortcut: 'Ctrl+Alt+2',
        icon: <Flame className="w-4 h-4 text-sky-400" />,
        run: () => selectPowerPreset('balanced', true),
      },
      {
        id: 'mode_performance',
        title: 'Switch Power Mode: Performance',
        subtitle: 'Maximum FPS & sustained turbo power (65W CPU / 115W GPU)',
        category: 'Power',
        shortcut: 'Ctrl+Alt+3',
        icon: <Flame className="w-4 h-4 text-red-400" />,
        run: () => selectPowerPreset('performance', true),
      },
      ...lightingPresets.map((preset) => ({
        id: `preset_${preset.id}`,
        title: `Lighting Preset: ${preset.name}`,
        subtitle: `Apply ${preset.effect.replace('_', ' ')} effect to keyboard`,
        category: 'Lighting',
        icon: <Sparkles className="w-4 h-4" style={{ color: preset.primaryColor }} />,
        run: () => selectLightingPreset(preset.id, true),
      })),
      {
        id: 'bright_up',
        title: 'Increase Keyboard Brightness (+20%)',
        subtitle: 'Boost backlight brightness',
        category: 'Lighting',
        shortcut: 'Ctrl+Alt+Up',
        icon: <Sun className="w-4 h-4 text-amber-300" />,
        run: () => adjustBrightness(20, true),
      },
      {
        id: 'bright_down',
        title: 'Decrease Keyboard Brightness (-20%)',
        subtitle: 'Dim keyboard backlight',
        category: 'Lighting',
        shortcut: 'Ctrl+Alt+Down',
        icon: <Sun className="w-4 h-4 text-zinc-400" />,
        run: () => adjustBrightness(-20, true),
      },
      {
        id: 'rgb_pause',
        title: isLightingPaused ? 'Resume Lighting Animation' : 'Pause Lighting Animation',
        subtitle: 'Toggle live RGB animation playback',
        category: 'Lighting',
        shortcut: 'Space',
        icon: <Play className="w-4 h-4 text-zinc-300" />,
        run: () => toggleLightingPaused(),
      },
      {
        id: 'test_kb',
        title: 'Test Keyboard Sync',
        subtitle: 'Flash a sweep wave across physical keyboard LEDs',
        category: 'Lighting',
        icon: <Keyboard className="w-4 h-4 text-red-400" />,
        run: () => void runTestKeyboardSync(),
      },
      {
        id: 'toggle_boost',
        title: boost.boostActive ? 'Revert Game Boost' : 'Engage 1-Click Game Boost',
        subtitle: 'Suspend background services & unlock 0.5ms timer',
        category: 'Boost',
        shortcut: 'Ctrl+Alt+B',
        icon: <Zap className="w-4 h-4 text-emerald-400" />,
        run: () => toggleBoost(!boost.boostActive),
      },
      {
        id: 'toggle_osd',
        title: osd.enabled ? 'Hide FPS / Temp OSD' : 'Show Minimal FPS / Temp OSD',
        subtitle: 'Toggle lightweight in-game telemetry overlay',
        category: 'Boost',
        shortcut: 'Ctrl+Alt+O',
        icon: <Monitor className="w-4 h-4 text-zinc-300" />,
        run: () => setOsd((prev) => ({ ...prev, enabled: !prev.enabled })),
      },
      {
        id: 'mux_adv',
        title: 'Display MUX: NVIDIA Advanced Optimus',
        subtitle: 'Automatic no-reboot GPU switching on 2.5K 180Hz panel',
        category: 'Display',
        icon: <Monitor className="w-4 h-4 text-sky-400" />,
        run: () => setMuxMode('advanced_optimus'),
      },
      {
        id: 'mux_dgpu',
        title: 'Display MUX: Discrete GPU Only',
        subtitle: 'Lowest latency direct RTX path',
        category: 'Display',
        icon: <Monitor className="w-4 h-4 text-red-400" />,
        run: () => setMuxMode('discrete_only'),
      },
      {
        id: 'tab_lighting',
        title: 'Go to Tab: Lighting',
        subtitle: 'Keyboard layout, presets & per-key painting',
        category: 'Navigate',
        shortcut: '1',
        icon: <Sparkles className="w-4 h-4 text-zinc-400" />,
        run: () => setActiveModule('lighting'),
      },
      {
        id: 'tab_power',
        title: 'Go to Tab: Power & Fans',
        subtitle: 'Power modes & real-time temperatures',
        category: 'Navigate',
        shortcut: '2',
        icon: <Flame className="w-4 h-4 text-zinc-400" />,
        run: () => setActiveModule('power'),
      },
      {
        id: 'tab_boost',
        title: 'Go to Tab: Game Boost',
        subtitle: 'One-click RAM boost, MUX & minimal OSD',
        category: 'Navigate',
        shortcut: '3',
        icon: <Zap className="w-4 h-4 text-zinc-400" />,
        run: () => setActiveModule('boost'),
      },
      {
        id: 'tab_shortcuts',
        title: 'Go to Tab: Shortcuts & Setup',
        subtitle: 'Rebind hotkeys & check hardware connections',
        category: 'Navigate',
        shortcut: '4',
        icon: <Keyboard className="w-4 h-4 text-zinc-400" />,
        run: () => setActiveModule('shortcuts'),
      },
      {
        id: 'open_help',
        title: 'Show Keyboard Shortcut Cheat Sheet',
        subtitle: 'View all global and in-app shortcuts',
        category: 'Help',
        shortcut: '?',
        icon: <Keyboard className="w-4 h-4 text-zinc-400" />,
        run: () => setCheatSheetOpen(true),
      },
    ];
    return base;
  }, [
    adjustBrightness,
    boost.boostActive,
    isLightingPaused,
    lightingPresets,
    osd.enabled,
    runTestKeyboardSync,
    selectLightingPreset,
    selectPowerPreset,
    setActiveModule,
    setCheatSheetOpen,
    setMuxMode,
    setOsd,
    toggleBoost,
    toggleLightingPaused,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.subtitle.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }, [items, query]);

  if (!commandPaletteOpen) return null;

  const execute = (item: CommandItem) => {
    item.run();
    setCommandPaletteOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setCommandPaletteOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) =>
        filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[selectedIdx]) {
      e.preventDefault();
      execute(filtered[selectedIdx]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
      onClick={() => setCommandPaletteOpen(false)}
      role="dialog"
      aria-label="Command Palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-white/[0.12] bg-[#161920] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            placeholder="Search lighting presets, power modes, MUX, or settings..."
            className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
          />
          <kbd className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-[#0E1014] border border-white/[0.08] text-zinc-400">
            Esc
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              No matching commands found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => execute(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    active ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                  }`}
                  style={
                    active
                      ? { boxShadow: `inset 2px 0 0 0 ${effectiveAccentHex}` }
                      : undefined
                  }
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-[#0E1014] border border-white/[0.06] shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-100 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-zinc-500 uppercase tracking-wider">
                      {item.category}
                    </span>
                    {item.shortcut && (
                      <kbd className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-[#0E1014] border border-white/[0.08] text-zinc-300">
                        {item.shortcut}
                      </kbd>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
