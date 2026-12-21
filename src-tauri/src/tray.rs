// Tray icon and its right-click menu. The menu is a thin trigger surface: every
// entry forwards to the main window, which stays the single owner of the
// settings document, so the tray can never drift from the UI.

use crate::state::AppState;
use crate::store;
use std::sync::Arc;
use tauri::menu::{IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Wry};

pub const TRAY_ID: &str = "main-tray";
/// Event emitted when a tray entry maps to a main-window action.
pub const TRAY_ACTION_EVENT: &str = "tray-action";
/// Event emitted with the preset index when a tray preset is clicked.
pub const TRAY_PRESET_EVENT: &str = "tray-preset";

const MAX_TRAY_PRESETS: usize = 12;

pub fn setup(app: &AppHandle) -> Result<(), String> {
    let presets = store::preset_summary(app);
    let menu = build_menu(app, &presets).map_err(|error| error.to_string())?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("BeatUpShade · 激舞挡板")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| handle_menu_event(app, &event.id().0))
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    builder.build(app).map_err(|error| error.to_string())?;

    if let Some(state) = app.try_state::<Arc<AppState>>() {
        if let Ok(mut signature) = state.tray_presets.lock() {
            *signature = signature_of(&presets);
        }
    }
    Ok(())
}

/// Rebuild the preset submenu after the settings were saved, but only when the
/// preset list actually changed.
pub fn sync_presets(app: &AppHandle) {
    let Some(state) = app.try_state::<Arc<AppState>>() else {
        return;
    };
    let presets = store::preset_summary(app);
    let signature = signature_of(&presets);
    {
        let Ok(mut cached) = state.tray_presets.lock() else {
            return;
        };
        if *cached == signature {
            return;
        }
        *cached = signature;
    }
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return;
    };
    match build_menu(app, &presets) {
        Ok(menu) => {
            if let Err(error) = tray.set_menu(Some(menu)) {
                eprintln!("Failed to refresh the tray preset menu: {error}");
            }
        }
        Err(error) => eprintln!("Failed to rebuild the tray menu: {error}"),
    }
}

fn signature_of(presets: &[(String, u32)]) -> String {
    presets
        .iter()
        .map(|(name, width)| format!("{name}:{width}"))
        .collect::<Vec<_>>()
        .join("|")
}

fn build_menu(app: &AppHandle, presets: &[(String, u32)]) -> tauri::Result<Menu<Wry>> {
    let toggle_overlay = MenuItem::with_id(
        app,
        "toggle-overlay",
        "显示 / 隐藏挡板",
        true,
        None::<&str>,
    )?;
    let toggle_toolbar = MenuItem::with_id(
        app,
        "toggle-mini-toolbar",
        "显示 / 隐藏悬浮条",
        true,
        None::<&str>,
    )?;
    let toggle_lock = MenuItem::with_id(
        app,
        "toggle-lock",
        "锁定 / 解锁挡板位置",
        true,
        None::<&str>,
    )?;

    let mut preset_items: Vec<MenuItem<Wry>> = Vec::new();
    if presets.is_empty() {
        preset_items.push(MenuItem::with_id(
            app,
            "preset-empty",
            "（暂无宽度预设）",
            false,
            None::<&str>,
        )?);
    } else {
        for (index, (name, width)) in presets.iter().take(MAX_TRAY_PRESETS).enumerate() {
            preset_items.push(MenuItem::with_id(
                app,
                format!("preset-{index}"),
                format!("{name} · {width} px"),
                true,
                None::<&str>,
            )?);
        }
        if presets.len() > MAX_TRAY_PRESETS {
            preset_items.push(MenuItem::with_id(
                app,
                "preset-overflow",
                format!(
                    "另有 {} 个预设，请使用悬浮条（F12）查看",
                    presets.len() - MAX_TRAY_PRESETS
                ),
                false,
                None::<&str>,
            )?);
        }
    }
    let preset_refs: Vec<&dyn IsMenuItem<Wry>> = preset_items
        .iter()
        .map(|item| item as &dyn IsMenuItem<Wry>)
        .collect();
    let presets_menu = Submenu::with_items(app, "宽度预设", true, &preset_refs)?;

    let export = MenuItem::with_id(app, "export-settings", "导出配置…", true, None::<&str>)?;
    let import = MenuItem::with_id(app, "import-settings", "导入配置…", true, None::<&str>)?;
    let open_main = MenuItem::with_id(app, "open-main", "打开主窗口", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出 BeatUpShade", true, None::<&str>)?;

    let separator_top = PredefinedMenuItem::separator(app)?;
    let separator_bottom = PredefinedMenuItem::separator(app)?;
    let separator_quit = PredefinedMenuItem::separator(app)?;

    Menu::with_items(
        app,
        &[
            &toggle_overlay,
            &toggle_toolbar,
            &toggle_lock,
            &presets_menu,
            &separator_top,
            &export,
            &import,
            &separator_bottom,
            &open_main,
            &separator_quit,
            &quit,
        ],
    )
}

fn handle_menu_event(app: &AppHandle, id: &str) {
    match id {
        "open-main" => show_main_window(app),
        "quit" => app.exit(0),
        "toggle-overlay" | "toggle-mini-toolbar" | "toggle-lock" | "export-settings"
        | "import-settings" => {
            if let Err(error) = app.emit(TRAY_ACTION_EVENT, id) {
                eprintln!("Failed to forward tray action {id}: {error}");
            }
        }
        other => {
            if let Some(index) = other
                .strip_prefix("preset-")
                .and_then(|index| index.parse::<usize>().ok())
            {
                if let Err(error) = app.emit(TRAY_PRESET_EVENT, index) {
                    eprintln!("Failed to forward tray preset {index}: {error}");
                }
            }
        }
    }
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}
