use serde::Serialize;
use std::fs;
use std::sync::{
    Arc, Condvar, Mutex,
    atomic::{AtomicBool, Ordering},
};
use std::time::Instant;
use tauri::{Emitter, Manager, PhysicalPosition, State, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

/// Set when this instance is launching from an explicit elevation relaunch.
/// Suppresses the single-instance arbitration so the elevated instance can
/// start even while the standard instance is still shutting down.
static ELEVATED_RELAUNCH: AtomicBool = AtomicBool::new(false);

/// How long a selected mask stays selected without any arrow-key or drag activity.
const SELECTION_IDLE_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(5);

fn touch_activity(state: &AppState) {
    if let Ok(mut last) = state.last_activity.lock() {
        *last = Some(Instant::now());
    }
}

fn selection_idle(state: &AppState) -> bool {
    match state.last_activity.lock() {
        Ok(last) => match *last {
            Some(last) => last.elapsed() >= SELECTION_IDLE_TIMEOUT,
            None => true,
        },
        Err(_) => false,
    }
}

struct AppState {
    target: Mutex<Option<isize>>,
    interaction: Mutex<InteractionSettings>,
    selected_mask: Mutex<Option<String>>,
    last_activity: Mutex<Option<Instant>>,
    overlay_visible: AtomicBool,
    picking_window: AtomicBool,
    mask_dragging: AtomicBool,
    /// Signals the background poller thread whenever visibility or picker mode
    /// changes, so it can sleep on the condvar instead of waking on a timer.
    poller_notify: Condvar,
    /// Guard for the poller's parked/active decision; paired with `poller_notify`.
    poller_lock: Mutex<bool>,
}

#[derive(Clone, Copy)]
struct InteractionSettings {
    width: u32,
    height: u32,
    position: f32,
    scale_factor: f32,
    locked: bool,
    shortcuts_enabled: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct InteractionAdjusted {
    width: u32,
    height: u32,
}

#[derive(Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
struct PickerHighlight {
    left: i32,
    top: i32,
    width: i32,
    height: i32,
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

fn settings_file(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let mut directory = app
        .path()
        .app_local_data_dir()
        .map_err(|error| error.to_string())?;
    directory.push("BeatUpShade");
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    directory.push("settings.json");
    Ok(directory)
}

#[tauri::command]
fn load_settings(app: tauri::AppHandle) -> Result<Option<serde_json::Value>, String> {
    let path = settings_file(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let contents = fs::read_to_string(&path).map_err(|error| error.to_string())?;
    serde_json::from_str(&contents)
        .map(Some)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn save_settings(app: tauri::AppHandle, mut settings: serde_json::Value) -> Result<(), String> {
    let path = settings_file(&app)?;
    if path.exists() {
        let contents = fs::read_to_string(&path).map_err(|error| error.to_string())?;
        match serde_json::from_str::<serde_json::Value>(&contents) {
            Ok(saved) => {
                if let Some(position) = saved
                    .get("miniToolbarPosition")
                    .filter(|position| !position.is_null())
                    .cloned()
                {
                    if let Some(settings) = settings.as_object_mut() {
                        settings.insert("miniToolbarPosition".to_string(), position);
                    }
                }
            }
            Err(error) => eprintln!("Failed to preserve mini toolbar position: {error}"),
        }
    }
    let contents = serde_json::to_vec_pretty(&settings).map_err(|error| error.to_string())?;
    fs::write(path, contents).map_err(|error| error.to_string())
}

/// Wake the background poller after visibility / picker-mode state changes.
fn notify_poller(state: &AppState) {
    let mut parked = state
        .poller_lock
        .lock()
        .expect("poller lock poisoned");
    *parked = false;
    state.poller_notify.notify_one();
}

fn save_mini_toolbar_position(app: &tauri::AppHandle,
    position: PhysicalPosition<i32>,
) -> Result<(), String> {
    let path = settings_file(app)?;
    let mut settings = if path.exists() {
        let contents = fs::read_to_string(&path).map_err(|error| error.to_string())?;
        serde_json::from_str::<serde_json::Value>(&contents).map_err(|error| error.to_string())?
    } else {
        serde_json::json!({})
    };
    let Some(settings) = settings.as_object_mut() else {
        return Err("设置文件格式无效，无法保存迷你悬浮条位置".to_string());
    };
    settings.insert(
        "miniToolbarPosition".to_string(),
        serde_json::json!({ "x": position.x, "y": position.y }),
    );
    let contents = serde_json::to_vec_pretty(&settings).map_err(|error| error.to_string())?;
    fs::write(path, contents).map_err(|error| error.to_string())
}

#[tauri::command]
fn list_target_windows(state: State<'_, Arc<AppState>>) -> Vec<TargetWindow> {
    let selected = *state.target.lock().expect("target lock poisoned");
    native::list_windows()
        .into_iter()
        .map(|mut window| {
            window.is_default = window.process_name.eq_ignore_ascii_case("audition.exe")
                || window.process_name.eq_ignore_ascii_case("BeatWorld.exe");
            window.selected = selected == Some(window.handle);
            window
        })
        .collect()
}

#[tauri::command]
fn set_interaction_settings(
    state: State<'_, Arc<AppState>>,
    width: u32,
    height: u32,
    position: f32,
    locked: bool,
    shortcuts_enabled: bool,
) -> Result<(), String> {
    let mut interaction = state
        .interaction
        .lock()
        .map_err(|error| error.to_string())?;
    interaction.width = width;
    interaction.height = height;
    interaction.position = position;
    interaction.locked = locked;
    interaction.shortcuts_enabled = shortcuts_enabled;
    if locked {
        state.mask_dragging.store(false, Ordering::SeqCst);
    }
    Ok(())
}

#[tauri::command]
fn set_overlay_scale_factor(
    state: State<'_, Arc<AppState>>,
    scale_factor: f32,
) -> Result<(), String> {
    if !scale_factor.is_finite() || scale_factor <= 0.0 {
        return Err("Invalid overlay scale factor".to_string());
    }
    state
        .interaction
        .lock()
        .map_err(|error| error.to_string())?
        .scale_factor = scale_factor;
    Ok(())
}

#[tauri::command]
fn set_mask_dragging(state: State<'_, Arc<AppState>>, dragging: bool) {
    state.mask_dragging.store(dragging, Ordering::SeqCst);
}

#[tauri::command]
fn start_window_picker(
    app: tauri::AppHandle,
    state: State<'_, Arc<AppState>>,
) -> Result<(), String> {
    *state
        .selected_mask
        .lock()
        .map_err(|error| error.to_string())? = None;
    app.emit("mask-selected", Option::<String>::None)
        .map_err(|error| error.to_string())?;
    state.mask_dragging.store(false, Ordering::SeqCst);
    state.picking_window.store(true, Ordering::SeqCst);
    notify_poller(&state);
    Ok(())
}

#[tauri::command]
fn set_selected_mask(
    app: tauri::AppHandle,
    state: State<'_, Arc<AppState>>,
    side: Option<String>,
) -> Result<(), String> {
    *state
        .selected_mask
        .lock()
        .map_err(|error| error.to_string())? = side.clone();
    if side.is_some() {
        touch_activity(&state);
    }
    app.emit("mask-selected", side)
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
fn toggle_mini_toolbar(app: tauri::AppHandle) -> Result<(), String> {
    let toolbar = app
        .get_webview_window("mini-toolbar")
        .ok_or_else(|| "找不到迷你悬浮条窗口".to_string())?;
    if toolbar.is_visible().map_err(|error| error.to_string())? {
        toolbar.hide().map_err(|error| error.to_string())
    } else {
        let saved_position = match load_settings(app.clone()) {
            Ok(Some(settings)) => settings.get("miniToolbarPosition").and_then(|position| {
                Some((
                    i32::try_from(position.get("x")?.as_i64()?).ok()?,
                    i32::try_from(position.get("y")?.as_i64()?).ok()?,
                ))
            }),
            Ok(None) => None,
            Err(error) => {
                eprintln!("Failed to read mini toolbar position: {error}");
                None
            }
        };
        if let Some((x, y)) = saved_position {
            toolbar
                .set_position(PhysicalPosition::new(x, y))
                .map_err(|error| error.to_string())?;
        } else if let Some(monitor) = toolbar
            .primary_monitor()
            .map_err(|error| error.to_string())?
        {
            let work_area = monitor.work_area();
            let size = toolbar.outer_size().map_err(|error| error.to_string())?;
            let x =
                work_area.position.x + work_area.size.width.saturating_sub(size.width) as i32 / 2;
            let y = work_area.position.y + work_area.size.height.saturating_sub(size.height) as i32;
            toolbar
                .set_position(PhysicalPosition::new(x, y))
                .map_err(|error| error.to_string())?;
        }
        toolbar.show().map_err(|error| error.to_string())?;
        toolbar.set_focus().map_err(|error| error.to_string())
    }
}

#[tauri::command]
fn open_preset_editor(app: tauri::AppHandle) -> Result<(), String> {
    let editor = app
        .get_webview_window("preset-editor")
        .ok_or_else(|| "找不到预设编辑器窗口".to_string())?;
    // Reload so the form reflects the latest settings every time it opens.
    let _ = editor.eval("location.reload()");
    editor.show().map_err(|error| error.to_string())?;
    editor.set_focus().map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
fn hide_preset_editor(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(editor) = app.get_webview_window("preset-editor") {
        editor.hide().map_err(|error| error.to_string())?;
    }
    Ok(())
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
    state.mask_dragging.store(false, Ordering::SeqCst);
    *state
        .selected_mask
        .lock()
        .map_err(|error| error.to_string())? = None;
    let visible = handle.is_some();
    state.overlay_visible.store(visible, Ordering::SeqCst);
    if !visible {
        state.mask_dragging.store(false, Ordering::SeqCst);
    }
    notify_poller(&state);
    let overlay = app
        .get_webview_window("overlay")
        .ok_or_else(|| "找不到挡板窗口".to_string())?;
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
    if !visible {
        *state
            .selected_mask
            .lock()
            .map_err(|error| error.to_string())? = None;
    }
    notify_poller(&state);
    let overlay = app
        .get_webview_window("overlay")
        .ok_or_else(|| "找不到挡板窗口".to_string())?;
    if !visible {
        overlay.hide().map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[cfg(windows)]
mod native {
    use super::{
        InteractionSettings, PickerHighlight, TargetWindow,
        toggle_mini_toolbar,
    };
    use std::{ffi::c_void, thread, time::Duration};
    use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

    type Hwnd = *mut c_void;
    type Handle = *mut c_void;
    type Bool = i32;
    type Dword = u32;
    type Lparam = isize;
    type MouseHook = *mut c_void;

    static PICKER_MOUSE_CLICKED: std::sync::atomic::AtomicBool =
        std::sync::atomic::AtomicBool::new(false);

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct Message {
        window: Hwnd,
        message: u32,
        wparam: usize,
        lparam: isize,
        time: Dword,
        point: Point,
        private: Dword,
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
        fn GetCursorPos(point: *mut Point) -> Bool;
        fn GetAsyncKeyState(key: i32) -> i16;
        fn WindowFromPoint(point: Point) -> Hwnd;
        fn GetAncestor(window: Hwnd, flags: u32) -> Hwnd;
        fn GetSystemMetrics(index: i32) -> i32;
        fn SetWindowsHookExW(
            hook_id: i32,
            callback: Option<unsafe extern "system" fn(i32, usize, isize) -> isize>,
            module: Hwnd,
            thread_id: Dword,
        ) -> MouseHook;
        fn CallNextHookEx(hook: MouseHook, code: i32, wparam: usize, lparam: isize) -> isize;
        fn UnhookWindowsHookEx(hook: MouseHook) -> Bool;
        fn GetMessageW(message: *mut Message, window: Hwnd, min: u32, max: u32) -> Bool;
        fn TranslateMessage(message: *const Message) -> Bool;
        fn DispatchMessageW(message: *const Message) -> Lparam;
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
        fn GetModuleHandleW(module_name: *const u16) -> Hwnd;
        fn GetLastError() -> Dword;
    }

    unsafe extern "system" fn picker_mouse_hook(code: i32, message: usize, data: isize) -> isize {
        if code >= 0 && message == 0x0201 {
            PICKER_MOUSE_CLICKED.store(true, std::sync::atomic::Ordering::SeqCst);
        }
        unsafe { CallNextHookEx(std::ptr::null_mut(), code, message, data) }
    }

    fn run_picker_mouse_hook() {
        let module = unsafe { GetModuleHandleW(std::ptr::null()) };
        let hook = unsafe { SetWindowsHookExW(14, Some(picker_mouse_hook), module, 0) };
        if hook.is_null() {
            eprintln!("Failed to install window picker mouse hook: {}", unsafe {
                GetLastError()
            });
            return;
        }

        loop {
            let mut message: Message = unsafe { std::mem::zeroed() };
            let result = unsafe { GetMessageW(&mut message, std::ptr::null_mut(), 0, 0) };
            if result <= 0 {
                if result < 0 {
                    eprintln!("Window picker mouse hook message loop failed: {}", unsafe {
                        GetLastError()
                    });
                }
                break;
            }
            unsafe {
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
        unsafe {
            UnhookWindowsHookEx(hook);
        }
    }

    #[repr(C)]
    struct KeyboardHookData {
        vk_code: u32,
        scan_code: u32,
        flags: u32,
        time: u32,
        extra_info: usize,
    }

    static KEYBOARD_STATE: std::sync::OnceLock<std::sync::Arc<super::AppState>> =
        std::sync::OnceLock::new();
    static HOOK_ADJUSTED: std::sync::atomic::AtomicBool =
        std::sync::atomic::AtomicBool::new(false);

    unsafe extern "system" fn keyboard_hook(code: i32, message: usize, data: isize) -> isize {
        let state = match KEYBOARD_STATE.get() {
            Some(state) => state,
            None => return unsafe { CallNextHookEx(std::ptr::null_mut(), code, message, data) },
        };
        let is_key_down = matches!(message, 0x0100 | 0x0104);
        let vk = unsafe { (*(data as *const KeyboardHookData)).vk_code };
        let is_arrow = matches!(vk, 0x25..=0x28);
        let should_consume = code >= 0 && is_key_down && is_arrow && {
            let selected = state.selected_mask.lock().ok();
            let interaction = state.interaction.lock().ok();
            state.overlay_visible.load(std::sync::atomic::Ordering::SeqCst)
                && matches!((selected.as_ref(), interaction.as_ref()), (Some(s), Some(i)) if s.is_some() && i.shortcuts_enabled && !i.locked)
        };
        if should_consume {
            if let Ok(mut interaction) = state.interaction.lock() {
                let old = (interaction.width, interaction.height);
                match vk {
                    0x25 => interaction.width = interaction.width.saturating_sub(1).max(20),
                    0x27 => interaction.width = interaction.width.saturating_add(1).min(500),
                    0x26 => interaction.height = interaction.height.saturating_add(1).min(250),
                    0x28 => interaction.height = interaction.height.saturating_sub(1).max(150),
                    _ => {}
                }
                if old != (interaction.width, interaction.height) {
                    super::touch_activity(state.as_ref());
                    HOOK_ADJUSTED.store(true, std::sync::atomic::Ordering::SeqCst);
                }
            }
            // Swallow the arrow key so it never reaches the focused background app.
            return 1;
        }
        unsafe { CallNextHookEx(std::ptr::null_mut(), code, message, data) }
    }

    fn run_keyboard_hook(state: std::sync::Arc<super::AppState>) {
        let _ = KEYBOARD_STATE.set(state);
        let module = unsafe { GetModuleHandleW(std::ptr::null()) };
        let hook = unsafe { SetWindowsHookExW(13, Some(keyboard_hook), module, 0) };
        if hook.is_null() {
            eprintln!("Failed to install keyboard hook: {}", unsafe { GetLastError() });
            return;
        }
        loop {
            let mut message: Message = unsafe { std::mem::zeroed() };
            let result = unsafe { GetMessageW(&mut message, std::ptr::null_mut(), 0, 0) };
            if result <= 0 {
                if result < 0 {
                    eprintln!("Keyboard hook message loop failed: {}", unsafe {
                        GetLastError()
                    });
                }
                break;
            }
            unsafe {
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
        unsafe {
            UnhookWindowsHookEx(hook);
        }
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
            title: String::from_utf16_lossy(&title[..title_len.max(0) as usize]),
            process_name: process_name(process_id),
            is_default: false,
            selected: false,
        });
        1
    }

    pub fn list_windows() -> Vec<TargetWindow> {
        let mut windows = enumerate_windows();
        windows.sort_by_key(|window| {
            if window.process_name.eq_ignore_ascii_case("audition.exe") {
                0
            } else if window.process_name.eq_ignore_ascii_case("BeatWorld.exe") {
                1
            } else {
                2
            }
        });
        windows
    }

    fn enumerate_windows() -> Vec<TargetWindow> {
        let mut windows: Vec<TargetWindow> = Vec::new();
        unsafe {
            EnumWindows(Some(collect_window), &mut windows as *mut _ as Lparam);
        }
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
        thread::spawn(run_picker_mouse_hook);
        let keyboard_target = target.clone();
        thread::spawn(move || run_keyboard_hook(keyboard_target));
        thread::spawn(move || {
            let mut last_bounds = None;
            let mut last_left_down = false;
            let mut last_f12_down = false;
            let mut last_picker_mode = false;
            let mut picker_input_armed = false;
            let mut last_picker_screen = None;
            let mut last_picker_highlight = None;
            let mut cursor_events_ignored = true;
            loop {
                // Park on a condvar while neither the overlay nor the picker is
                // active. The state commands wake us through `poller_notify`, so
                // an idle app does not wake on any timer at all.
                let active = target.overlay_visible.load(std::sync::atomic::Ordering::SeqCst)
                    || target.picking_window.load(std::sync::atomic::Ordering::SeqCst);
                if !active {
                    let mut parked = target
                        .poller_lock
                        .lock()
                        .expect("poller lock poisoned");
                    // Re-check under the lock to avoid a missed notify between
                    // the atomic read and parking.
                    while !target.overlay_visible.load(std::sync::atomic::Ordering::SeqCst)
                        && !target.picking_window.load(std::sync::atomic::Ordering::SeqCst)
                    {
                        parked = target
                            .poller_notify
                            .wait(parked)
                            .expect("poller condvar wait failed");
                    }
                    continue;
                }
                let f12_down = unsafe { GetAsyncKeyState(0x7B) } < 0;
                if f12_down && !last_f12_down {
                    if let Err(error) = toggle_mini_toolbar(app.clone()) {
                        eprintln!("Failed to toggle mini toolbar: {error}");
                    }
                }
                last_f12_down = f12_down;

                let left_state = unsafe { GetAsyncKeyState(0x01) };
                let left_down = left_state < 0;
                let left_clicked = (left_down && !last_left_down) || (left_state & 1 != 0);
                let picker_requested = target
                    .picking_window
                    .load(std::sync::atomic::Ordering::SeqCst);
                let picker_mouse_clicked =
                    PICKER_MOUSE_CLICKED.swap(false, std::sync::atomic::Ordering::SeqCst);
                if picker_requested && !last_picker_mode {
                    picker_input_armed = false;
                }
                if (left_clicked || picker_mouse_clicked) && picker_requested && picker_input_armed
                {
                    if target
                        .picking_window
                        .swap(false, std::sync::atomic::Ordering::SeqCst)
                    {
                        picker_input_armed = false;
                        last_picker_mode = false;
                        last_picker_screen = None;
                        last_picker_highlight = None;
                        if let Err(error) =
                            app.emit("window-picker-highlight", Option::<PickerHighlight>::None)
                        {
                            eprintln!("Failed to clear window picker highlight: {error}");
                        }
                        if let Err(error) = app.emit("window-picker-mode", false) {
                            eprintln!("Failed to stop window picker mode: {error}");
                        }
                        *target
                            .selected_mask
                            .lock()
                            .expect("selected mask lock poisoned") = None;
                        if let Some(handle) = window_at_cursor() {
                            if enumerate_windows()
                                .iter()
                                .any(|window| window.handle == handle)
                            {
                                if let Err(error) = app.emit("target-window-picked", handle) {
                                    eprintln!("Failed to emit picked window: {error}");
                                }
                            }
                        }
                        super::notify_poller(&target);
                    }
                } else if left_clicked
                    && !picker_requested
                    && target
                        .overlay_visible
                        .load(std::sync::atomic::Ordering::SeqCst)
                {
                    let selected = *target.target.lock().expect("target lock poisoned");
                    let interaction = *target
                        .interaction
                        .lock()
                        .expect("interaction lock poisoned");
                    if interaction.locked {
                        *target
                            .selected_mask
                            .lock()
                            .expect("selected mask lock poisoned") = None;
                        if let Err(error) = app.emit("mask-selected", Option::<String>::None) {
                            eprintln!("Failed to clear selected mask: {error}");
                        }
                    } else if let (Some(handle), Some(point)) = (selected, cursor_position()) {
                        let side = rect(handle).and_then(|bounds| {
                            mask_side(&bounds, point, interaction).map(str::to_string)
                        });
                        *target
                            .selected_mask
                            .lock()
                            .expect("selected mask lock poisoned") = side.clone();
                        if side.is_some() {
                            super::touch_activity(target.as_ref());
                        }
                        if let Err(error) = app.emit("mask-selected", side) {
                            eprintln!("Failed to emit selected mask: {error}");
                        }
                    } else {
                        *target
                            .selected_mask
                            .lock()
                            .expect("selected mask lock poisoned") = None;
                    }
                }
                last_left_down = left_down;
                let picking_window = target
                    .picking_window
                    .load(std::sync::atomic::Ordering::SeqCst);
                if picking_window {
                    if !last_picker_mode {
                        last_picker_mode = true;
                        last_bounds = None;
                        last_picker_screen = None;
                        if let Err(error) = app.emit("window-picker-mode", true) {
                            eprintln!("Failed to start window picker mode: {error}");
                        }
                    }
                    if !left_down {
                        picker_input_armed = true;
                    }
                    if let Some(bounds) = virtual_screen_rect() {
                        if let Some(overlay) = app.get_webview_window("overlay") {
                            let current = (bounds.left, bounds.top, bounds.right, bounds.bottom);
                            if last_picker_screen != Some(current) {
                                if let Err(error) = place_overlay(&overlay, &bounds) {
                                    eprintln!("Failed to position window picker overlay: {error}");
                                } else {
                                    last_picker_screen = Some(current);
                                }
                            }
                            match overlay.is_visible() {
                                Ok(false) => {
                                    if let Err(error) = overlay.show() {
                                        eprintln!("Failed to show window picker overlay: {error}");
                                    }
                                }
                                Err(error) => {
                                    eprintln!("Failed to query window picker overlay: {error}");
                                }
                                Ok(true) => {}
                            }
                        }
                    }
                    let highlight = picker_highlight();
                    if highlight != last_picker_highlight {
                        if let Err(error) = app.emit("window-picker-highlight", highlight) {
                            eprintln!("Failed to update window picker highlight: {error}");
                        }
                        last_picker_highlight = highlight;
                    }
                } else if last_picker_mode {
                    picker_input_armed = false;
                    last_picker_mode = false;
                    last_picker_screen = None;
                    last_picker_highlight = None;
                    if let Err(error) = app.emit("window-picker-mode", false) {
                        eprintln!("Failed to stop window picker mode: {error}");
                    }
                } else {
                    picker_input_armed = false;
                }
                let selected_mask = target
                    .selected_mask
                    .lock()
                    .expect("selected mask lock poisoned")
                    .clone();
                if selected_mask.is_some() && super::selection_idle(target.as_ref()) {
                    *target
                        .selected_mask
                        .lock()
                        .expect("selected mask lock poisoned") = None;
                    if let Err(error) = app.emit("mask-selected", Option::<String>::None) {
                        eprintln!("Failed to auto-deselect mask: {error}");
                    }
                }
                let selected = *target.target.lock().expect("target lock poisoned");
                let overlay_visible = target
                    .overlay_visible
                    .load(std::sync::atomic::Ordering::SeqCst);
                let interaction = *target
                    .interaction
                    .lock()
                    .expect("interaction lock poisoned");
                if HOOK_ADJUSTED.swap(false, std::sync::atomic::Ordering::SeqCst) {
                    if let Err(error) = app.emit(
                        "interaction-adjusted",
                        super::InteractionAdjusted {
                            width: interaction.width,
                            height: interaction.height,
                        },
                    ) {
                        eprintln!("Failed to emit adjusted dimensions: {error}");
                    }
                }
                let mask_dragging = target
                    .mask_dragging
                    .load(std::sync::atomic::Ordering::SeqCst);
                let pointer_over_mask = !picking_window
                    && overlay_visible
                    && !interaction.locked
                    && selected
                        .and_then(|handle| rect(handle))
                        .and_then(|bounds| {
                            cursor_position()
                                .and_then(|point| mask_side(&bounds, point, interaction))
                        })
                        .is_some();
                let allow_cursor_events = !picking_window
                    && overlay_visible
                    && !interaction.locked
                    && (mask_dragging
                        || (left_down && selected_mask.is_some())
                        || pointer_over_mask);
                let overlay = app.get_webview_window("overlay");
                if let Some(overlay) = overlay {
                    let ignore_cursor_events = !allow_cursor_events;
                    if cursor_events_ignored != ignore_cursor_events {
                        if let Err(error) = overlay.set_ignore_cursor_events(ignore_cursor_events) {
                            eprintln!("Failed to update overlay mouse pass-through: {error}");
                        }
                        cursor_events_ignored = ignore_cursor_events;
                    }
                    if !picking_window && overlay_visible {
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
                        if !picking_window {
                            last_bounds = None;
                            if let Ok(true) = overlay.is_visible() {
                                if let Err(error) = overlay.hide() {
                                    eprintln!("Failed to hide window picker overlay: {error}");
                                }
                            }
                        }
                    }
                }
                thread::sleep(Duration::from_millis(10));
            }
        });
    }


    fn cursor_position() -> Option<Point> {
        let mut point = Point { x: 0, y: 0 };
        (unsafe { GetCursorPos(&mut point) } != 0).then_some(point)
    }

    fn window_at_cursor() -> Option<isize> {
        let point = cursor_position()?;
        let window = unsafe { WindowFromPoint(point) };
        if !window.is_null() {
            let root = unsafe { GetAncestor(window, 2) };
            if !root.is_null() {
                let mut process_id = 0;
                unsafe {
                    GetWindowThreadProcessId(root, &mut process_id);
                }
                if process_id != unsafe { GetCurrentProcessId() } && rect(root as isize).is_some() {
                    return Some(root as isize);
                }
            }
        }
        enumerate_windows().into_iter().find_map(|window| {
            let bounds = rect(window.handle)?;
            (point.x >= bounds.left
                && point.x < bounds.right
                && point.y >= bounds.top
                && point.y < bounds.bottom)
                .then_some(window.handle)
        })
    }

    fn virtual_screen_rect() -> Option<Rect> {
        let left = unsafe { GetSystemMetrics(76) };
        let top = unsafe { GetSystemMetrics(77) };
        let width = unsafe { GetSystemMetrics(78) };
        let height = unsafe { GetSystemMetrics(79) };
        (width > 0 && height > 0).then_some(Rect {
            left,
            top,
            right: left + width,
            bottom: top + height,
        })
    }

    fn picker_highlight() -> Option<PickerHighlight> {
        let screen = virtual_screen_rect()?;
        let handle = window_at_cursor()?;
        let bounds = rect(handle)?;
        Some(PickerHighlight {
            left: bounds.left - screen.left,
            top: bounds.top - screen.top,
            width: bounds.right - bounds.left,
            height: bounds.bottom - bounds.top,
        })
    }

    fn mask_side(
        bounds: &Rect,
        point: Point,
        settings: InteractionSettings,
    ) -> Option<&'static str> {
        let vertical_center =
            bounds.top + ((bounds.bottom - bounds.top) as f32 * settings.position / 100.0) as i32;
        // Native cursor coordinates are physical pixels; mask dimensions are CSS pixels.
        let half_height = (settings.height as f32 * settings.scale_factor / 2.0) as i32;
        if point.y < vertical_center - half_height || point.y > vertical_center + half_height {
            return None;
        }
        let midpoint = bounds.left + (bounds.right - bounds.left) / 2;
        let width = (settings.width as f32 * settings.scale_factor) as i32;
        if point.x >= bounds.left && point.x < midpoint && point.x < bounds.left + width {
            Some("left")
        } else if point.x >= midpoint && point.x <= bounds.right && point.x > bounds.right - width {
            Some("right")
        } else {
            None
        }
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
        let windows = list_windows();
        ["audition.exe", "BeatWorld.exe"]
            .iter()
            .find_map(|preferred| {
                windows
                    .iter()
                    .find(|window| window.process_name.eq_ignore_ascii_case(preferred))
                    .map(|window| window.handle)
            })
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

#[cfg(windows)]
mod elevation {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    #[repr(C)]
    struct ShellInfo {
        cb_size: u32,
        f_mask: u32,
        hwnd: isize,
        lp_verb: *const u16,
        lp_file: *const u16,
        lp_params: *const u16,
        lp_dir: *const u16,
        n_show: i32,
        h_inst: isize,
        id_list: *const u8,
        lp_info: *const u8,
        hkey: isize,
        dw_mask_state: u32,
        hkey_class: isize,
        psz_class: *const u16,
    }

    unsafe extern "system" {
        fn ShellExecuteExW(info: *mut ShellInfo) -> i32;
        fn GetTokenInformation(
            token: isize,
            info_class: u32,
            info: *mut u8,
            info_len: u32,
            return_len: *mut u32,
        ) -> i32;
        fn OpenProcessToken(process: isize, access: u32, token: *mut isize) -> i32;
        fn GetCurrentProcess() -> isize;
    }

    /// Whether the current process runs with an elevated (administrator) token.
    pub fn is_elevated() -> bool {
        let mut token: isize = 0;
        // TOKEN_QUERY = 0x0008
        if unsafe { OpenProcessToken(GetCurrentProcess(), 0x0008, &mut token) } == 0 {
            return false;
        }
        // TokenElevation = 2
        let mut elevation: u32 = 0;
        let mut len: u32 = 0;
        let ok = unsafe {
            GetTokenInformation(
                token,
                2,
                &mut elevation as *mut u32 as *mut u8,
                4,
                &mut len,
            )
        };
        ok != 0 && elevation != 0
    }

    /// Relaunch the current executable elevated, surfacing the UAC prompt.
    /// Returns `Ok(true)` when an elevated instance was handed to the shell;
    /// `Ok(false)` when the user declined the consent prompt.
    pub fn relaunch_elevated() -> Result<bool, String> {
        let exe = std::env::current_exe().map_err(|error| error.to_string())?;
        let exe_dir = exe
            .parent()
            .map(|dir| dir.as_os_str().to_owned())
            .ok_or_else(|| "无法定位程序所在目录".to_string())?;

        let mut verb: Vec<u16> = OsStr::new("runas").encode_wide().collect();
        verb.push(0);
        let mut file: Vec<u16> = exe.as_os_str().encode_wide().collect();
        file.push(0);
        // Marker arg so the elevated instance skips single-instance arbitration.
        let mut params: Vec<u16> = OsStr::new("--elevated-relaunch").encode_wide().collect();
        params.push(0);
        let mut dir: Vec<u16> = exe_dir.encode_wide().collect();
        dir.push(0);

        // SEE_MASK_NOCLOSEPROCESS = 0x00000040
        let mut info = ShellInfo {
            cb_size: std::mem::size_of::<ShellInfo>() as u32,
            f_mask: 0x00000040,
            hwnd: 0,
            lp_verb: verb.as_ptr(),
            lp_file: file.as_ptr(),
            lp_params: params.as_ptr(),
            lp_dir: dir.as_ptr(),
            n_show: 1, // SW_SHOWNORMAL
            h_inst: 0,
            id_list: std::ptr::null(),
            lp_info: std::ptr::null(),
            hkey: 0,
            dw_mask_state: 0,
            hkey_class: 0,
            psz_class: std::ptr::null(),
        };

        let ok = unsafe { ShellExecuteExW(&mut info) };
        if ok == 0 {
            // ERROR_CANCELLED = 1223: user declined the UAC consent prompt.
            let err = std::io::Error::last_os_error();
            if err.raw_os_error() == Some(1223) {
                return Ok(false);
            }
            return Err(format!("提权启动失败：{}", err));
        }
        // Keep the spawned process handle open until this standard instance
        // exits; dropping it closes the handle but does not terminate the child.
        if info.h_inst != 0 {
            // Keep the spawned process handle; not closing it does not terminate
            // the elevated child, and avoids a duplicate extern declaration.
            let _ = info.h_inst;
        }
        Ok(true)
    }
}

#[tauri::command]
fn is_running_as_admin() -> bool {
    #[cfg(windows)]
    {
        // Prefer the OS elevation token; fall back to the relaunch marker if the
        // token query cannot be read, so the elevated hand-off still disables the
        // button instead of leaving it clickable.
        let elevated = elevation::is_elevated();
        if elevated || ELEVATED_RELAUNCH.load(Ordering::Relaxed) {
            true
        } else {
            false
        }
    }
    #[cfg(not(windows))]
    {
        false
    }
}

#[tauri::command]
fn relaunch_as_admin(app: tauri::AppHandle) -> Result<bool, String> {
    #[cfg(windows)]
    {
        match elevation::relaunch_elevated() {
            Ok(true) => {
                // Give the elevated instance a head start before this standard
                // instance exits, so the mutex can be released cleanly.
                let handle = app.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(350));
                    handle.exit(0);
                });
                Ok(true)
            }
            Ok(false) => Ok(false),
            Err(error) => Err(error),
        }
    }
    #[cfg(not(windows))]
    {
        Ok(false)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // The manifest is asInvoker: double-clicking starts with the standard user
    // token, and "Run as administrator" elevates on demand. We deliberately do
    // NOT ShellExecute `runas` here: when UAC is declined or the elevated
    // relaunch cannot start, the single-instance plugin can otherwise pair a
    // standard and an elevated instance into a launch/exit loop.

    // The relaunched elevated instance passes an explicit marker argument so it
    // skips the single-instance mutex arbitration: the standard instance may
    // still be alive (its process teardown is a background thread), and a
    // plain relaunch would then be treated as a duplicate and exit immediately.
    let launched_via_relaunch = std::env::args().any(|arg| arg == "--elevated-relaunch");
    ELEVATED_RELAUNCH.store(launched_via_relaunch, Ordering::Relaxed);

    let mut builder = tauri::Builder::default();

    // Only register the single-instance arbitration for normal double-click
    // launches. The elevated relaunch hand-off must not compete for the mutex
    // while the standard instance is still tearing down.
    if !launched_via_relaunch {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            // A second launch must not become a second owner of the global hotkeys:
            // focus the window that is already running instead.
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let action = if shortcut.matches(Modifiers::empty(), Code::Escape) {
                        Some("minimize-width")
                    } else if shortcut.matches(Modifiers::empty(), Code::F3) {
                        Some("toggle-overlay")
                    } else if shortcut.matches(Modifiers::CONTROL, Code::KeyN) {
                        Some("add-preset")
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
                interaction: Mutex::new(InteractionSettings {
                    width: 200,
                    height: 200,
                    position: 68.7,
                    scale_factor: 1.0,
                    locked: false,
                    shortcuts_enabled: true,
                }),
                selected_mask: Mutex::new(None),
                last_activity: Mutex::new(None),
                overlay_visible: AtomicBool::new(selected.is_some()),
                picking_window: AtomicBool::new(false),
                mask_dragging: AtomicBool::new(false),
                poller_notify: Condvar::new(),
                poller_lock: Mutex::new(false),
            });
            app.manage(state.clone());

            if let Some(overlay) = app.get_webview_window("overlay") {
                overlay.set_ignore_cursor_events(true)?;
                overlay.set_always_on_top(true)?;
                overlay.set_focusable(false)?;
            }

            #[cfg(windows)]
            native::track_window(app.handle().clone(), state);

            let shortcuts = [
                Shortcut::new(None, Code::Escape),
                Shortcut::new(None, Code::F3),
                Shortcut::new(Some(Modifiers::CONTROL), Code::KeyN),
            ];
            let mut missing: Vec<Shortcut> = Vec::new();
            for shortcut in shortcuts {
                if app.global_shortcut().is_registered(shortcut) {
                    continue;
                }
                if let Err(error) = app.global_shortcut().register(shortcut) {
                    eprintln!("Failed to register a global shortcut: {error}");
                    missing.push(shortcut);
                }
            }
            if !missing.is_empty() {
                // The hotkeys were taken by another process (usually a leftover instance of
                // this same app). Keep retrying so they come back on their own once it exits,
                // instead of staying dead until the next restart.
                let handle = app.handle().clone();
                let mut waiting = missing;
                std::thread::spawn(move || {
                    for _ in 0..60 {
                        std::thread::sleep(std::time::Duration::from_secs(3));
                        let mut still_missing: Vec<Shortcut> = Vec::new();
                        for shortcut in waiting.clone() {
                            if handle.global_shortcut().is_registered(shortcut) {
                                continue;
                            }
                            if handle.global_shortcut().register(shortcut).is_err() {
                                still_missing.push(shortcut);
                            }
                        }
                        let recovered = still_missing.len() < waiting.len();
                        waiting = still_missing;
                        if waiting.is_empty() {
                            eprintln!("Global shortcuts recovered after contention");
                            break;
                        }
                        if recovered {
                            eprintln!("Partially recovered global shortcuts, retrying the rest");
                        }
                    }
                });
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Keep the preset editor alive: hide instead of destroying it, so it can
            // be reopened by Ctrl+N / the add button without recreating the window.
            if window.label() == "preset-editor" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let _ = window.hide();
                    api.prevent_close();
                }
                return;
            }
            if window.label() == "mini-toolbar" {
                if let WindowEvent::Moved(position) = event {
                    if let Err(error) = save_mini_toolbar_position(window.app_handle(), *position) {
                        eprintln!("Failed to save mini toolbar position: {error}");
                    }
                }
                return;
            }
            if window.label() != "main" || !matches!(event, WindowEvent::CloseRequested { .. }) {
                return;
            }

            if let Some(state) = window.try_state::<Arc<AppState>>() {
                state.overlay_visible.store(false, Ordering::SeqCst);
                if let Ok(mut selected_mask) = state.selected_mask.lock() {
                    *selected_mask = None;
                }
                notify_poller(&state);
            }
            for label in ["overlay", "mini-toolbar", "preset-editor"] {
                if let Some(child) = window.app_handle().get_webview_window(label) {
                    if let Err(error) = child.close() {
                        eprintln!("Failed to close {label} while closing main window: {error}");
                    }
                }
            }
            // Close the whole process tree: the main window is the last thing the
            // user closes, so leaving behind hidden overlay / toolbar / editor
            // webviews or worker threads would orphan the app.
            window.app_handle().exit(0);
        })
        .invoke_handler(tauri::generate_handler![
            list_target_windows,
            select_target_window,
            set_overlay_visible,
            set_interaction_settings,
            set_overlay_scale_factor,
            set_mask_dragging,
            set_selected_mask,
            start_window_picker,
            toggle_mini_toolbar,
            open_preset_editor,
            hide_preset_editor,
            load_settings,
            save_settings,
            relaunch_as_admin,
            is_running_as_admin
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
