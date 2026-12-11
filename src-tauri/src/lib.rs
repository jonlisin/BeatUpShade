use tauri::{Emitter, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

#[tauri::command]
fn set_overlay_visible(app: tauri::AppHandle, visible: bool) -> Result<(), String> {
    let overlay = app
        .get_webview_window("overlay")
        .ok_or_else(|| "找不到挡板窗口".to_string())?;
    if visible {
        overlay
            .set_ignore_cursor_events(true)
            .map_err(|error| error.to_string())?;
        overlay.show().map_err(|error| error.to_string())?;
    } else {
        overlay.hide().map_err(|error| error.to_string())?;
    }
    Ok(())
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
        .invoke_handler(tauri::generate_handler![set_overlay_visible])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
