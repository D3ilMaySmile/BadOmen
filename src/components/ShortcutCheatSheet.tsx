import React from 'react';
import { Keyboard, Settings2, X } from 'lucide-react';
import { useBadOmen } from '../state/useBadOmenStore';

export const ShortcutCheatSheet: React.FC = () => {
  const {
    cheatSheetOpen,
    setCheatSheetOpen,
    shortcuts,
    setActiveModule,
    effectiveAccentHex,
  } = useBadOmen();

  if (!cheatSheetOpen) return null;

  const globalList = shortcuts.filter((s) => s.scope === 'global');
  const inAppList = shortcuts.filter((s) => s.scope === 'in_app');

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => setCheatSheetOpen(false)}
      role="dialog"
      aria-label="Keyboard Shortcuts Cheat Sheet"
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-white/[0.12] bg-[#161920] shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-5 h-5" style={{ color: effectiveAccentHex }} />
            <div>
              <h2 className="text-sm font-semibold text-white">Keyboard Shortcuts</h2>
              <p className="text-xs text-zinc-400">
                Control BAD OMEN inside full-screen games or right from the dashboard.
              </p>
            </div>
          </div>
          <button
            onClick={() => setCheatSheetOpen(false)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            aria-label="Close cheat sheet"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              System-Wide Global Hotkeys
            </div>
            <div className="space-y-1.5">
              {globalList.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0E1014] border border-white/[0.06]"
                >
                  <span className="text-xs text-zinc-200">{s.label}</span>
                  <kbd className="text-[11px] font-mono-tabular px-2 py-0.5 rounded bg-[#161920] border border-white/[0.1] text-zinc-200">
                    {s.accelerator}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              In-App Navigation & Canvas Keys
            </div>
            <div className="space-y-1.5">
              {inAppList.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0E1014] border border-white/[0.06]"
                >
                  <span className="text-xs text-zinc-200">{s.label}</span>
                  <kbd className="text-[11px] font-mono-tabular px-2 py-0.5 rounded bg-[#161920] border border-white/[0.1] text-zinc-200">
                    {s.accelerator}
                  </kbd>
                </div>
              ))}
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0E1014] border border-white/[0.06]">
                <span className="text-xs text-zinc-200">Navigate Canvas Keys</span>
                <kbd className="text-[11px] font-mono-tabular px-2 py-0.5 rounded bg-[#161920] border border-white/[0.1] text-zinc-200">
                  Arrow Keys
                </kbd>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
          <span className="text-xs text-zinc-500">
            Click any global shortcut in Shortcuts & Setup to rebind it.
          </span>
          <button
            onClick={() => {
              setCheatSheetOpen(false);
              setActiveModule('shortcuts');
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-white cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" /> Customize Hotkeys
          </button>
        </div>
      </div>
    </div>
  );
};
