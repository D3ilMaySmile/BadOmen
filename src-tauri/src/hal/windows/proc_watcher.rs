use crate::hal::mock::watcher::MockProcessWatcher;
use crate::hal::types::{BoostState, ForegroundProcessEvent, ServiceSuspendState};
use crate::hal::{HalFuture, ProcessWatcher};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};
use windows::core::{s, w, PCSTR, PWSTR};
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
use windows::Win32::System::Services::{
    CloseServiceHandle, ControlService, OpenSCManagerW, OpenServiceW, QueryServiceStatusEx,
    SC_MANAGER_CONNECT, SC_STATUS_PROCESS_INFO, SERVICE_CONTROL_CONTINUE, SERVICE_CONTROL_PAUSE,
    SERVICE_PAUSE_CONTINUE, SERVICE_PAUSED, SERVICE_QUERY_STATUS, SERVICE_RUNNING,
    SERVICE_STATUS, SERVICE_STATUS_PROCESS,
};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId};

type NtSetTimerResolutionFn = unsafe extern "system" fn(u32, u8, *mut u32) -> i32;

fn apply_nt_timer_resolution(enable_half_ms: bool) -> f32 {
    unsafe {
        if let Ok(ntdll) = GetModuleHandleW(w!("ntdll.dll")) {
            if let Some(proc_addr) = GetProcAddress(ntdll, PCSTR(s!("NtSetTimerResolution").as_ptr())) {
                let func: NtSetTimerResolutionFn = std::mem::transmute(proc_addr);
                let mut current_res: u32 = 0;
                // 5000 = 0.500 ms (in 100ns units)
                let desired: u32 = 5000;
                let set_flag: u8 = if enable_half_ms { 1 } else { 0 };
                let status = func(desired, set_flag, &mut current_res);
                if status == 0 && current_res > 0 {
                    return (current_res as f32) / 10_000.0;
                }
            }
        }
    }
    if enable_half_ms { 0.5 } else { 15.625 }
}

fn try_control_win32_service(service_name: &str, pause: bool) -> ServiceSuspendState {
    unsafe {
        let Ok(scm) = OpenSCManagerW(None, None, SC_MANAGER_CONNECT) else {
            return ServiceSuspendState::Skipped;
        };
        let wide_name: Vec<u16> = service_name.encode_utf16().chain(std::iter::once(0)).collect();
        let Ok(svc) = OpenServiceW(
            scm,
            windows::core::PCWSTR(wide_name.as_ptr()),
            SERVICE_QUERY_STATUS | SERVICE_PAUSE_CONTINUE,
        ) else {
            let _ = CloseServiceHandle(scm);
            return ServiceSuspendState::Skipped;
        };

        let mut ssp = SERVICE_STATUS_PROCESS::default();
        let mut needed = 0u32;
        let queried = QueryServiceStatusEx(
            svc,
            SC_STATUS_PROCESS_INFO,
            Some(std::slice::from_raw_parts_mut(
                &mut ssp as *mut _ as *mut u8,
                std::mem::size_of::<SERVICE_STATUS_PROCESS>(),
            )),
            &mut needed,
        )
        .is_ok();

        let mut result_state = if queried && ssp.dwCurrentState == SERVICE_PAUSED {
            ServiceSuspendState::Suspended
        } else {
            ServiceSuspendState::Running
        };

        let mut status = SERVICE_STATUS::default();
        if pause && queried && ssp.dwCurrentState == SERVICE_RUNNING {
            if ControlService(svc, SERVICE_CONTROL_PAUSE, &mut status).is_ok() {
                result_state = ServiceSuspendState::Suspended;
            } else {
                result_state = ServiceSuspendState::Skipped;
            }
        } else if !pause && queried && ssp.dwCurrentState == SERVICE_PAUSED {
            if ControlService(svc, SERVICE_CONTROL_CONTINUE, &mut status).is_ok() {
                result_state = ServiceSuspendState::Running;
            }
        }

        let _ = CloseServiceHandle(svc);
        let _ = CloseServiceHandle(scm);
        result_state
    }
}

/// Windows foreground `.exe` watcher + SCM service suspender + `NtSetTimerResolution` enforcer.
pub struct WindowsProcessWatcher {
    inner: MockProcessWatcher,
}

impl WindowsProcessWatcher {
    pub fn new() -> Self {
        Self {
            inner: MockProcessWatcher::new(),
        }
    }

    fn query_active_window() -> Option<ForegroundProcessEvent> {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0.is_null() {
                return None;
            }
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 {
                return None;
            }

            let mut title_buf = [0u16; 256];
            let title_len = GetWindowTextW(hwnd, &mut title_buf);
            let window_title = String::from_utf16_lossy(&title_buf[..title_len.max(0) as usize]);

            let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
            let mut path_buf = [0u16; 512];
            let mut path_len = path_buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                handle,
                PROCESS_NAME_FORMAT(0),
                PWSTR(path_buf.as_mut_ptr()),
                &mut path_len,
            )
            .is_ok();
            let _ = CloseHandle(handle);

            if !ok {
                return None;
            }
            let full_path = String::from_utf16_lossy(&path_buf[..path_len as usize]);
            let exe_name = Path::new(&full_path)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or(full_path);

            let ts = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);

            Some(ForegroundProcessEvent {
                pid,
                exe_name,
                window_title,
                matched_profile_id: None,
                timestamp_ms: ts,
            })
        }
    }
}

impl ProcessWatcher for WindowsProcessWatcher {
    fn current_foreground<'a>(&'a self) -> HalFuture<'a, Option<ForegroundProcessEvent>> {
        Box::pin(async move {
            if let Some(sim) = self.inner.current_foreground().await? {
                return Ok(Some(sim));
            }
            Ok(Self::query_active_window())
        })
    }

    fn simulate_foreground<'a>(&'a self, exe_name: Option<String>) -> HalFuture<'a, Option<ForegroundProcessEvent>> {
        self.inner.simulate_foreground(exe_name)
    }

    fn get_boost_state<'a>(&'a self) -> HalFuture<'a, BoostState> {
        self.inner.get_boost_state()
    }

    fn engage_boost<'a>(&'a self, enabled: bool) -> HalFuture<'a, BoostState> {
        Box::pin(async move {
            let mut state = self.inner.engage_boost(enabled).await?;
            for svc in &mut state.services {
                if svc.enabled_for_boost {
                    let real = try_control_win32_service(&svc.service_name, enabled);
                    if real != ServiceSuspendState::Skipped {
                        svc.state = real;
                    }
                }
            }
            Ok(state)
        })
    }

    fn set_high_res_timer<'a>(&'a self, enabled: bool) -> HalFuture<'a, BoostState> {
        Box::pin(async move {
            let mut state = self.inner.set_high_res_timer(enabled).await?;
            state.timer_resolution_ms = apply_nt_timer_resolution(enabled);
            Ok(state)
        })
    }

    fn purge_standby_ram<'a>(&'a self) -> HalFuture<'a, BoostState> {
        self.inner.purge_standby_ram()
    }

    fn clean_shader_cache<'a>(&'a self) -> HalFuture<'a, BoostState> {
        self.inner.clean_shader_cache()
    }
}
