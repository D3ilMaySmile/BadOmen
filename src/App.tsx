import React, { useEffect } from 'react';
import { BadOmenProvider, useBadOmen } from './state/useBadOmenStore';
import { TopTelemetryStrip } from './components/TopTelemetryStrip';
import { TrayFlyout } from './components/TrayFlyout';
import { CommandPalette } from './components/CommandPalette';
import { ShortcutCheatSheet } from './components/ShortcutCheatSheet';
import { CornerOsdToast } from './components/CornerOsdToast';
import { LightingStudio } from './modules/LightingStudio';
import { PowerFansTab } from './modules/PowerFansTab';
import { GameBoostTab } from './modules/GameBoostTab';
import { ShortcutsSetupTab } from './modules/ShortcutsSetupTab';
import { isTauriRuntime } from './services/halBridge';

const WorkspaceShell: React.FC = () => {
  const {
    activeModule,
    setActiveModule,
    commandPaletteOpen,
    setCommandPaletteOpen,
    cheatSheetOpen,
    setCheatSheetOpen,
    trayOpen,
    setTrayOpen,
    advancedOpen,
    toggleAdvancedDrawer,
    toggleLightingPaused,
    selectPowerPreset,
    cycleLightingPreset,
    adjustBrightness,
    boost,
    toggleBoost,
    setOsd,
    showCornerNotification,
    effectiveAccentHex,
  } = useBadOmen();

  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Ctrl+K -> Command Palette (works everywhere inside app)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
        return;
      }

      // Esc -> Dismiss modals / drawers
      if (e.key === 'Escape') {
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
          return;
        }
        if (cheatSheetOpen) {
          setCheatSheetOpen(false);
          return;
        }
        if (trayOpen) {
          setTrayOpen(false);
          return;
        }
        if (advancedOpen[activeModule === 'shortcuts' ? 'lighting' : activeModule]) {
          toggleAdvancedDrawer(
            activeModule === 'shortcuts' ? 'lighting' : activeModule
          );
          return;
        }
      }

      // Web preview fallback for global hotkeys when outside Tauri native runtime
      if (!isTauriRuntime() && e.ctrlKey && e.altKey) {
        if (e.key === '1') {
          e.preventDefault();
          selectPowerPreset('eco', true);
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          selectPowerPreset('balanced', true);
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          selectPowerPreset('performance', true);
          return;
        }
        if (e.key.toLowerCase() === 'l') {
          e.preventDefault();
          cycleLightingPreset();
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          adjustBrightness(20, true);
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          adjustBrightness(-20, true);
          return;
        }
        if (e.key.toLowerCase() === 'b') {
          e.preventDefault();
          const next = !boost.boostActive;
          toggleBoost(next);
          showCornerNotification({
            title: next ? 'Game Boost Enabled' : 'Game Boost Reverted',
            detail: next ? 'Background bloat paused' : 'Desktop services restored',
            accentHex: next ? '#22C55E' : '#F59E0B',
          });
          return;
        }
        if (e.key.toLowerCase() === 'o') {
          e.preventDefault();
          setOsd((prev) => {
            const next = !prev.enabled;
            showCornerNotification({
              title: next ? 'FPS / Temp OSD Enabled' : 'FPS / Temp OSD Hidden',
              detail: 'Compact corner overlay',
              accentHex: effectiveAccentHex,
            });
            return { ...prev, enabled: next };
          });
          return;
        }
      }

      if (commandPaletteOpen || cheatSheetOpen || isEditableTarget(e.target)) {
        return;
      }

      // In-app single key navigation (no Ctrl/Alt modifiers)
      if (!e.ctrlKey && !e.altKey && !e.metaKey) {
        if (e.key === '1') {
          e.preventDefault();
          setActiveModule('lighting');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          setActiveModule('power');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          setActiveModule('boost');
          return;
        }
        if (e.key === '4') {
          e.preventDefault();
          setActiveModule('shortcuts');
          return;
        }
        if (e.key === '?') {
          e.preventDefault();
          setCheatSheetOpen(true);
          return;
        }
        if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          toggleLightingPaused();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeModule,
    adjustBrightness,
    advancedOpen,
    boost.boostActive,
    cheatSheetOpen,
    commandPaletteOpen,
    cycleLightingPreset,
    effectiveAccentHex,
    selectPowerPreset,
    setActiveModule,
    setCheatSheetOpen,
    setCommandPaletteOpen,
    setOsd,
    setTrayOpen,
    showCornerNotification,
    toggleAdvancedDrawer,
    toggleBoost,
    toggleLightingPaused,
    trayOpen,
  ]);

  const renderModule = () => {
    switch (activeModule) {
      case 'lighting':
        return <LightingStudio />;
      case 'power':
        return <PowerFansTab />;
      case 'boost':
        return <GameBoostTab />;
      case 'shortcuts':
        return <ShortcutsSetupTab />;
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0E1014] text-zinc-100 flex flex-col">
      <TopTelemetryStrip />
      <main className="flex-1 min-h-0 overflow-y-auto px-5 py-6 hud-grid-bg">
        {renderModule()}
      </main>
      <TrayFlyout />
      <CommandPalette />
      <ShortcutCheatSheet />
      <CornerOsdToast />
    </div>
  );
};

export const App: React.FC = () => (
  <BadOmenProvider>
    <WorkspaceShell />
  </BadOmenProvider>
);

export default App;
