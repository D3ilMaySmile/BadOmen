# BAD OMEN

**Lightweight, zero-bloat Windows hardware control center & universal RGB lighting studio** built with **Tauri v2 (Rust)** + **React 19 / TypeScript / Tailwind CSS v4** as a streamlined replacement for HP OMEN Gaming Hub.

## Key Features
- **Zero-Bloat Footprint:** ~48 MB WorkingSet RAM, `<1%` idle CPU, zero ads/store tabs/telemetry trackers, native system tray quick-switcher (`300px` popover).
- **4 Focused Tabs + Progressive Disclosure:**
  1. **Lighting (`1`)** — 5 physical keyboard layouts (`Laptop 4-Zone RGB`, `Laptop Per-Key + Numpad`, `TKL 80%`, `75% / 65%`, `60% Mini`), click/drag per-key painting, 6 one-click effects (`Solid`, `Breathe`, `Smooth Wave`, `Keypress Ripple`, `Audio Reactive`, `Battery Indicator`), `Test Keyboard Sync` wave, **Dim on Battery** / **Turn Off on Sleep**, plus a collapsible **Advanced Controls** drawer with full multi-layer blend compositor.
  2. **Power & Fans (`2`)** — 1-click **Eco / Balanced / Performance** mode cards wired to Windows processor boost/power-overlay policies & live telemetry, plus collapsible custom Catmull-Rom fan curves, CPU PL1/PL2/Tau, GPU TGP, Curve Optimizer undervolting, and crash-watchdog controls.
  3. **Game Boost (`3`)** — 1-click service suspender & Standby RAM cleaner (`0.5ms` high-res timer), Graphics MUX switcher (`NVIDIA Advanced Optimus`, `Discrete GPU Only`, `MSHybrid`, `iGPU Eco` + `180Hz / 60Hz` panel toggle), minimal corner OSD overlay, plus collapsible Network QoS, full OSD builder, per-game auto-profiles, and mouse DPI/macro controls.
  4. **Shortcuts & Setup (`4`)** — Click-to-rebind **Global System Hotkeys** (`tauri-plugin-global-shortcut` working inside full-screen games) and multi-backend hardware auto-detection diagnostics.
- **Keyboard-First Shortcuts & Command Palette:** `Ctrl+K` fuzzy Command Palette, `1`–`4` tabs, `Space` pause/resume RGB, `Arrow Keys` + `Enter` canvas key painting, `?` shortcut cheat sheet, `Esc` dismiss, plus `Ctrl+Alt+1/2/3`, `Ctrl+Alt+L`, `Ctrl+Alt+Up/Down`, `Ctrl+Alt+B`, and `Ctrl+Alt+O`.
- **Universal Keyboard RGB Compatibility:** Probes Direct HID `LampArray` (`UsagePage 0x0059`, bypassing OS Dynamic Lighting disabled gates), WinRT `Windows.Devices.Lights.LampArray`, HP OMEN/HyperX USB HID (`0x03F0` / `0x0951` / `0x36AE`), and OpenRGB SDK (`:6742`) / QMK VIA (`0xFF60`/`0x0061`), with a safe Preview Fallback.

## Prebuilt Windows Binaries (`dist-windows/`)
- Installer: [BAD OMEN_0.1.0_x64-setup.exe](dist-windows/BAD%20OMEN_0.1.0_x64-setup.exe)
- Portable: [bad-omen.exe](dist-windows/bad-omen.exe) (keep next to [WebView2Loader.dll](dist-windows/WebView2Loader.dll))

## Development & Building

```bash
npm install
npm run test         # Vitest unit tests for RGB shaders, layouts & thermal/fan model
npm run build        # TypeScript check + Vite production bundle
npm run tauri dev    # Launch native Tauri dev window
npm run tauri build  # Build standalone EXE & NSIS installer into dist-windows/
```

For Rust backend tests:
```bash
cargo test --manifest-path src-tauri/Cargo.toml
```
