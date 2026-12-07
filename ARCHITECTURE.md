# BAD OMEN — System Architecture & Repository Blueprint

**BAD OMEN** is a zero-bloat Windows desktop hardware control center built on **Tauri v2** (native Rust core + WebView2 UI) designed to replace every module of HP OMEN Gaming Hub with deterministic resource usage (**<60 MB RAM**, **<1% idle CPU**, zero telemetry, zero Chromium Electron bundle, zero cloud dependency).

---

## 1. Repository Layout

```text
bad-omen/
├── ARCHITECTURE.md                 # System architecture, HAL contracts & Windows API mapping
├── README.md                       # Quickstart, dev modes (Browser Sim vs Tauri Native), verification
├── package.json                    # React 19 + TypeScript + Tailwind v4 + Tauri CLI/API
├── vite.config.ts                  # Vite bundler & dev server (:1420)
├── tsconfig.json                   # Strict TypeScript config with @/* alias
├── index.html                      # Dark obsidian shell entry
│
├── src/                            # Frontend (React 19 + TypeScript + HTML5 Canvas)
│   ├── main.tsx                    # React root mount
│   ├── index.css                   # Obsidian palette, custom scrollbars, tabular numerals
│   ├── types/
│   │   └── hal.ts                  # TypeScript mirror of Rust HAL structs, commands, events
│   ├── services/
│   │   ├── halBridge.ts            # Unified IPC bridge (Tauri invoke/listen + browser mock fallback)
│   │   ├── telemetrySim.ts         # Deterministic real-time physics & sensor simulator
│   │   └── rgbEngine.ts            # 60 FPS compositor-grade spatial RGB shader & blend engine
│   ├── state/
│   │   └── useBadOmenStore.tsx     # Centralized reactive state, auto-profile linker, dynamic accent sync
│   ├── components/
│   │   ├── TopTelemetryStrip.tsx   # Persistent hardware strip, AC/Battery sim, tray toggle, active profile
│   │   ├── LeftRail.tsx            # 7-module navigation rail with live status indicators
│   │   ├── TrayFlyout.tsx          # Simulated system-tray quick-switch flyout
│   │   └── SimControlDrawer.tsx    # Hardware workload, game .exe launch, WHEA & crash simulator
│   └── modules/
│       ├── LightingStudio.tsx      # Module 1: 2D Spatial Canvas, Compositor Stack, Mask Painter, Shaders
│       ├── ThermalsPower.tsx       # Module 2: Telemetry waveforms, PL1/PL2/Tau/TGP, Catmull-Rom Fan Splines
│       ├── TuningMux.tsx           # Modules 3 & 4: Undervolt/CO, V/F Lock, Watchdog, MUX Signal Router
│       ├── NetworkBoost.tsx        # Modules 5 & 6: WFP QoS, Multi-NIC Split, Service Suspender, Timer/RAM
│       ├── OsdOverlay.tsx          # Module 7: Draggable HUD widgets over live frame-paced viewport
│       ├── GameProfiles.tsx        # Module 8a: .exe Process Watcher & full-stack auto-profile linker
│       └── PeripheralsStudio.tsx   # Module 8b: Mouse DPI/8kHz polling, key remaps, macros & onboard sync
│
└── src-tauri/                      # Native Rust Core + HAL + Windows Drivers
    ├── Cargo.toml                  # Lean crates: tauri v2, tokio, serde, windows-rs, hidapi
    ├── build.rs                    # tauri_build::build()
    ├── tauri.conf.json             # Single-instance tray app, frameless/dark window, WebView2 flags
    ├── capabilities/
    │   └── default.json            # Scoped Tauri v2 permissions (core, tray, window, events)
    └── src/
        ├── main.rs                 # Desktop binary entrypoint
        ├── lib.rs                  # App setup, HAL selection (Mock vs Win32), tray menu, telemetry loop
        ├── commands.rs             # Tauri #[tauri::command] RPC handlers exposed to React
        ├── events.rs               # Typed telemetry & profile-switch broadcast payloads
        └── hal/
            ├── mod.rs              # Hardware Abstraction Layer traits + HalRegistry container
            ├── types.rs            # Shared serializable structs across HAL & IPC
            ├── mock/               # Full simulation backend (runs on any OS without OMEN hardware)
            │   ├── mod.rs
            │   ├── lighting.rs     # Virtual spatial frame receiver + OpenRGB telemetry counters
            │   ├── thermal.rs      # Coupled RC thermal dissipation & fan RPM physics model
            │   ├── power.rs        # Simulated MSR/NVAPI offset state + watchdog boot-flag guard
            │   ├── mux.rs          # Simulated MUX topology & battery refresh-rate automation
            │   ├── network.rs      # Virtual WFP packet scheduler & multi-NIC latency model
            │   └── watcher.rs      # Simulated foreground .exe lifecycle & service suspender
            └── windows/            # Production Windows API adapters (cfg(target_os = "windows"))
                ├── mod.rs
                ├── omen_wmi_hid.rs # HP OMEN BIOS WMI (0x20008 commands) + hidapi per-key matrix + OpenRGB TCP
                ├── audio_dxgi.rs   # WASAPI loopback FFT capture & DXGI Desktop Duplication ambilight
                ├── thermal_lhm.rs  # LibreHardwareMonitor / WMI ACPI sensor poller & EC fan curve register driver
                ├── tuning_msr.rs   # Intel FIVR MSR / AMD SMU Curve Optimizer, NVAPI V/F lock, WHEA ETW, Boot Flag
                ├── display_mux.rs  # Advanced Optimus / BIOS MUX switch, EnumDisplaySettingsEx, ICC gamut clamp
                ├── wfp_qos.rs      # Windows Filtering Platform (FwpmEngineOpen0) QoS + interface binding
                ├── boost_win32.rs  # SCM Service suspender, NtSetTimerResolution(5000), NtSetSystemInformation standby purge
                └── proc_watcher.rs # SetWinEventHook(EVENT_SYSTEM_FOREGROUND) + QueryFullProcessImageNameW
```

---

## 2. HAL Trait Architecture & Windows API Mapping

Every hardware capability is isolated behind an `async` / thread-safe Rust trait inside `src-tauri/src/hal/mod.rs`. The runtime instantiates either `MockHal` (default when `BAD_OMEN_BACKEND=mock` or on non-OMEN machines) or `WindowsHal` without changing any command handler or frontend code.

| Rust HAL Trait | Core Responsibilities | Windows Implementation Path |
|---|---|---|
| `LightingDriver` | Push RGB frames (`[u8; 3]` zones), query device topology, OpenRGB TCP sync, battery dim policy | HP OMEN WMI (`hpqBIntM` ACPI/WMI BIOS `0x20008`) + `hidapi` USB HID 4-zone/per-key reports + OpenRGB SDK (`127.0.0.1:6742`) |
| `ThermalController` | Read CPU/GPU/VRAM/Battery telemetry, apply PL1/PL2/Tau/TGP, upload multi-point fan spline + hysteresis | WMI/EC register fan table + Intel Dynamic Tuning / `Win32_PerfFormattedData` / LibreHardwareMonitor shared memory (`Global\\LibreHardwareMonitor`) |
| `PowerTuner` | Apply CPU mV/CO offsets, GPU Core/VRAM/VF lock, run AVX2 transient check, arm/disarm boot-flag watchdog | Ring-0/signed WinRing0 or PawnIO MSR (`0x150` FIVR) / AMD SMU mailbox, `nvapi64.dll` `NvAPI_GPU_ClockClientClkVfPointsSet`, Windows Event Log `Microsoft-Windows-Kernel-WHEA`, Registry/EFI boot guard flag |
| `DisplayMux` | Switch MSHybrid / Adv. Optimus / dGPU / iGPU Eco, set refresh rate, overdrive, ICC color gamut | NVIDIA NVAPI Dynamic Display Mux (`NvAPI_Disp_SetOutputMode`), `ChangeDisplaySettingsExW`, `SetDeviceGammaRamp` / WCS `InstallColorProfileW` |
| `NetworkShaper` | Classify process sockets, apply DSCP/bandwidth caps, split-route Ethernet vs Wi-Fi, measure ping/jitter | Windows Filtering Platform (`FwpmEngineOpen0`, callout/DSCP QoS policy), `IP_UNICAST_IF` socket binding, `IcmpSendEcho2` telemetry |
| `ProcessWatcher` | Watch foreground `.exe` transitions, snapshot & pause non-essential services, purge standby RAM, set 0.5ms timer | `SetWinEventHook(EVENT_SYSTEM_FOREGROUND)`, `OpenSCManagerW` / `ControlService`, `NtSetSystemInformation(SystemMemoryListInformation)`, `NtSetTimerResolution(5000)` |

---

## 3. Zero-Bloat Memory & CPU Engineering Strategy

1. **No Electron / Chromium Bundle:** Uses Windows built-in WebView2 (`wry` + `tao`) with `--disable-gpu-vsync` off and paused WebView rendering when minimized to the system tray (tray icon lives purely in Rust `< 8 MB` RSS when hidden).
2. **Event-Driven Process Watcher:** Uses `SetWinEventHook` OS callbacks instead of polling `CreateToolhelp32Snapshot` every second (`~0.01%` idle CPU).
3. **Zero-Allocation Telemetry Ring Buffers:** Fixed-size pre-allocated structs in Rust emitted over a single batched Tauri event (`telemetry://tick`, 1 Hz idle / 2 Hz active) rather than high-frequency JSON churn.
4. **Compositor Frame Pacing:** Spatial RGB shader loop clamps to `30 FPS` or `60 FPS`, auto-drops to `0 FPS` (static off/dim) on battery or display sleep.
