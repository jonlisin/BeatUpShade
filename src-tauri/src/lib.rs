use serde::Serialize;
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::{Emitter, Manager, State};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

struct AppState {
    target: Mutex<Option<isize>>,
    overlay_visible: AtomicBool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TargetWindow {
    handle: isize,
    title: String,
    process_name: String,
    is_default: bool,
    selected: bool,
}

#[tauri::command]
fn list_target_windows(state: State<'_, Arc<AppState>>) -> Vec<TargetWindow> {
    let selected = *state.target.lock().expect("target lock poisoned");
    native::list_windows()
        .into_iter()
        .map(|mut window| {
            window.is_default = window.process_name.eq_ignore_ascii_case("audition.exe");
            window.selected = selected == Some(window.handle);
            window
        })
        .collect()
}

#[tauri::command]
fn select_target_window(
    app: tauri::AppHandle,
    state: State<'_, Arc<AppState>>,
    handle: Option<isize>,
) -> Result<(), String> {
    if let Some(handle) = handle {
        if !native::list_windows()
            .iter()
            .any(|window| window.handle == handle)
        {
            return Err("目标窗口已关闭或不可用，请刷新窗口列表".to_string());
        }
    }

    *state.target.lock().map_err(|error| error.to_string())? = handle;
    let visible = handle.is_some();
    state.overlay_visible.store(visible, Ordering::SeqCst);
    let overlay = app
        .get_webview_window("overlay")
        .ok_or_else(|| "找不到遮罩窗口".to_string())?;
    if !visible {
        overlay.hide().map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_overlay_visible(
    app: tauri::AppHandle,
    state: State<'_, Arc<AppState>>,
    visible: bool,
) -> Result<(), String> {
    if visible
        && state
            .target
            .lock()
            .map_err(|error| error.to_string())?
            .is_none()
    {
        return Err("请先选择目标窗口".to_string());
    }
    state.overlay_visible.store(visible, Ordering::SeqCst);
    let overlay = app
        .get_webview_window("overlay")
        .ok_or_else(|| "找不到遮罩窗口".to_string())?;
    if !visible {
        overlay.hide().map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[cfg(windows)]
mod native {
    use super::TargetWindow;
    use std::{ffi::c_void, thread, time::Duration};
    use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

    type Hwnd = *mut c_void;
    type Handle = *mut c_void;
    type Bool = i32;
    type Dword = u32;
    type Lparam = isize;

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn EnumWindows(
            callback: Option<unsafe extern "system" fn(Hwnd, Lparam) -> Bool>,
            data: Lparam,
        ) -> Bool;
        fn GetWindowTextW(window: Hwnd, text: *mut u16, max_count: i32) -> i32;
        fn GetWindowThreadProcessId(window: Hwnd, process_id: *mut Dword) -> Dword;
        fn GetWindowRect(window: Hwnd, rect: *mut Rect) -> Bool;
        fn IsWindowVisible(window: Hwnd) -> Bool;
        fn IsIconic(window: Hwnd) -> Bool;
    }

    #[link(name = "dwmapi")]
    unsafe extern "system" {
        fn DwmGetWindowAttribute(
            window: Hwnd,
            attribute: Dword,
            value: *mut c_void,
            size: Dword,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn OpenProcess(access: Dword, inherit_handle: Bool, process_id: Dword) -> Handle;
        fn QueryFullProcessImageNameW(
            process: Handle,
            flags: Dword,
            path: *mut u16,
            size: *mut Dword,
        ) -> Bool;
        fn CloseHandle(handle: Handle) -> Bool;
        fn GetCurrentProcessId() -> Dword;
    }

    fn process_name(process_id: Dword) -> String {
        let process = unsafe { OpenProcess(0x1000, 0, process_id) };
        if process.is_null() {
            return String::new();
        }
        let mut path = vec![0u16; 32_768];
        let mut size = path.len() as Dword;
        let success =
            unsafe { QueryFullProcessImageNameW(process, 0, path.as_mut_ptr(), &mut size) != 0 };
        unsafe {
            CloseHandle(process);
        }
        if !success {
            return String::new();
        }
        String::from_utf16_lossy(&path[..size as usize])
            .rsplit(['\\', '/'])
            .next()
            .unwrap_or_default()
            .to_string()
    }

    unsafe extern "system" fn collect_window(window: Hwnd, data: Lparam) -> Bool {
        if unsafe { IsWindowVisible(window) } == 0 {
            return 1;
        }
        let mut title = vec![0u16; 1024];
        let title_len = unsafe { GetWindowTextW(window, title.as_mut_ptr(), title.len() as i32) };
        if title_len <= 0 {
            return 1;
        }
        let mut process_id = 0;
        unsafe {
            GetWindowThreadProcessId(window, &mut process_id);
        }
        if process_id == unsafe { GetCurrentProcessId() } {
            return 1;
        }
        let windows = unsafe { &mut *(data as *mut Vec<TargetWindow>) };
        windows.push(TargetWindow {
            handle: window as isize,
            title: String::from_utf16_lossy(&title[..title_len as usize]),
            process_name: process_name(process_id),
            is_default: false,
            selected: false,
        });
        1
    }

    pub fn list_windows() -> Vec<TargetWindow> {
        let mut windows: Vec<TargetWindow> = Vec::new();
        unsafe {
            EnumWindows(Some(collect_window), &mut windows as *mut _ as Lparam);
        }
        windows.sort_by_key(|window| !window.process_name.eq_ignore_ascii_case("audition.exe"));
        windows
    }

    fn rect(handle: isize) -> Option<Rect> {
        let window = handle as Hwnd;
        if unsafe { IsWindowVisible(window) } == 0 || unsafe { IsIconic(window) } != 0 {
            return None;
        }
        let mut rect = Rect {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        let extended_bounds = unsafe {
            DwmGetWindowAttribute(
                window,
                9,
                &mut rect as *mut Rect as *mut c_void,
                std::mem::size_of::<Rect>() as Dword,
            ) == 0
        };
        if !extended_bounds && unsafe { GetWindowRect(window, &mut rect) } == 0 {
            return None;
        }
        if rect.right <= rect.left || rect.bottom <= rect.top {
            return None;
        }
        Some(rect)
    }

    pub fn track_window(app: AppHandle, target: std::sync::Arc<super::AppState>) {
        thread::spawn(move || {
            let mut last_bounds = None;
            loop {
                let selected = *target.target.lock().expect("target lock poisoned");
                let overlay = app.get_webview_window("overlay");
                if let Some(overlay) = overlay {
                    if target
                        .overlay_visible
                        .load(std::sync::atomic::Ordering::SeqCst)
                    {
                        if let Some(handle) = selected {
                            if let Some(bounds) = rect(handle) {
                                let current =
                                    (handle, bounds.left, bounds.top, bounds.right, bounds.bottom);
                                if last_bounds != Some(current) {
                                    match place_overlay(&overlay, &bounds) {
                                        Ok(()) => last_bounds = Some(current),
                                        Err(error) => {
                                            eprintln!("Failed to position overlay: {error}")
                                        }
                                    }
                                }
                                match overlay.is_visible() {
                                    Ok(false) => {
                                        if let Err(error) = overlay.show() {
                                            eprintln!("Failed to show overlay: {error}");
                                        }
                                    }
                                    Err(error) => {
                                        eprintln!("Failed to query overlay visibility: {error}")
                                    }
                                    Ok(true) => {}
                                }
                            } else {
                                last_bounds = None;
                                if let Err(error) = overlay.hide() {
                                    eprintln!("Failed to hide overlay: {error}");
                                }
                            }
                        } else {
                            last_bounds = None;
                            if let Err(error) = overlay.hide() {
                                eprintln!("Failed to hide overlay: {error}");
                            }
                        }
                    } else {
                        last_bounds = None;
                    }
                }
                thread::sleep(Duration::from_millis(50));
            }
        });
    }

    fn place_overlay(overlay: &WebviewWindow, bounds: &Rect) -> Result<(), String> {
        let width = (bounds.right - bounds.left) as u32;
        let height = (bounds.bottom - bounds.top) as u32;
        overlay
            .set_position(PhysicalPosition::new(bounds.left, bounds.top))
            .map_err(|error| error.to_string())?;
        overlay
            .set_size(PhysicalSize::new(width, height))
            .map_err(|error| error.to_string())
    }

    pub fn default_target() -> Option<isize> {
        list_windows()
            .into_iter()
            .find(|window| window.process_name.eq_ignore_ascii_case("audition.exe"))
            .map(|window| window.handle)
    }
}

#[cfg(not(windows))]
mod native {
    use super::TargetWindow;

    pub fn list_windows() -> Vec<TargetWindow> {
        Vec::new()
    }

    pub fn default_target() -> Option<isize> {
        None
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let action = if shortcut.matches(Modifiers::empty(), Code::F3) {
                        Some("toggle-overlay")
                    } else if shortcut.matches(Modifiers::empty(), Code::F10) {
                        Some("toggle-ruler")
                    } else {
                        None
                    };
                    if let Some(action) = action {
                        if let Err(error) = app.emit("shortcut-action", action) {
                            eprintln!("Failed to emit shortcut action: {error}");
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            let selected = native::default_target();
            let state = Arc::new(AppState {
                target: Mutex::new(selected),
                overlay_visible: AtomicBool::new(selected.is_some()),
            });
            app.manage(state.clone());

            if let Some(overlay) = app.get_webview_window("overlay") {
                overlay.set_ignore_cursor_events(true)?;
                overlay.set_always_on_top(true)?;
            }

            #[cfg(windows)]
            native::track_window(app.handle().clone(), state);

            let shortcuts = [
                Shortcut::new(None, Code::F3),
                Shortcut::new(None, Code::F10),
            ];
            for shortcut in shortcuts {
                if let Err(error) = app.global_shortcut().register(shortcut) {
                    eprintln!("Failed to register a global shortcut: {error}");
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_target_windows,
            select_target_window,
            set_overlay_visible
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
