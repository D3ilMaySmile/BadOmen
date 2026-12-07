import React from 'react';
import { useBadOmen } from '../state/useBadOmenStore';

export const CornerOsdToast: React.FC = () => {
  const { cornerNotification, osd, telemetry, display, effectiveAccentHex } = useBadOmen();

  return (
    <>
      {/* Minimal corner hotkey OSD notification (auto-hides after 2 seconds) */}
      {cornerNotification && (
        <div
          key={cornerNotification.id}
          className="fixed bottom-5 right-5 z-50 min-w-[240px] max-w-xs rounded-2xl border border-white/[0.12] bg-[#161920]/95 backdrop-blur-md px-4 py-3 shadow-2xl flex items-center gap-3 pointer-events-none"
        >
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{
              backgroundColor: cornerNotification.accentHex ?? effectiveAccentHex,
              boxShadow: `0 0 12px ${cornerNotification.accentHex ?? effectiveAccentHex}`,
            }}
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              {cornerNotification.title}
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {cornerNotification.detail}
            </div>
          </div>
        </div>
      )}

      {/* Optional minimal in-app/in-game corner FPS & Temp pill (toggled by Ctrl+Alt+O or Game Boost tab) */}
      {osd.enabled && (
        <div
          className="fixed bottom-5 left-5 z-40 rounded-xl border border-white/[0.12] bg-[#0E1014]/90 backdrop-blur-md px-3.5 py-2 shadow-xl font-mono-tabular text-[11px] text-zinc-200 flex items-center gap-3 pointer-events-none"
          style={{ opacity: Math.max(0.4, osd.opacityPct / 100) }}
        >
          <span className="font-bold" style={{ color: effectiveAccentHex }}>
            {telemetry.fps.toFixed(0)} FPS
          </span>
          <span className="text-zinc-600">•</span>
          <span>CPU {telemetry.cpuTempC.toFixed(0)}°C</span>
          <span className="text-zinc-600">•</span>
          <span>GPU {telemetry.gpuTempC.toFixed(0)}°C</span>
          <span className="text-zinc-600 hidden sm:inline">•</span>
          <span className="hidden sm:inline text-zinc-400">{display.activeRefreshHz}Hz</span>
        </div>
      )}
    </>
  );
};
