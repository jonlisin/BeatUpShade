// User-rebindable global shortcuts.
//
// The arrow-key mask tweaks run on a low-level keyboard hook and the "-" lock
// toggle only applies while the main window is focused, so neither is managed
// here: only the three system-wide actions are.

use crate::state::AppState;
use std::collections::HashMap;
use std::str::FromStr;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

pub const ACTION_TOGGLE_OVERLAY: &str = "toggle-overlay";
pub const ACTION_MINIMIZE_WIDTH: &str = "minimize-width";
pub const ACTION_ADD_PRESET: &str = "add-preset";

/// System-wide actions in registration order.
pub const GLOBAL_ACTIONS: [&str; 3] = [
    ACTION_TOGGLE_OVERLAY,
    ACTION_MINIMIZE_WIDTH,
    ACTION_ADD_PRESET,
];

pub fn default_binding(action: &str) -> &'static str {
    match action {
        ACTION_TOGGLE_OVERLAY => "F3",
        ACTION_MINIMIZE_WIDTH => "Esc",
        ACTION_ADD_PRESET => "Ctrl+N",
        _ => "",
    }
}

/// Keys owned by the arrow-key mask tweak; binding them globally would fight it.
const RESERVED_KEYS: [&str; 8] = [
    "ARROWUP", "ARROWDOWN", "ARROWLEFT", "ARROWRIGHT", "UP", "DOWN", "LEFT", "RIGHT",
];

/// Parse an accelerator such as `F3`, `Esc` or `Ctrl+Shift+B`.
pub fn parse_binding(binding: &str) -> Option<Shortcut> {
    let trimmed = binding.trim();
    if trimmed.is_empty() {
        return None;
    }
    let key = trimmed
        .split('+')
        .next_back()
        .unwrap_or("")
        .trim()
        .to_uppercase();
    if RESERVED_KEYS.contains(&key.as_str()) {
        return None;
    }
    Shortcut::from_str(trimmed).ok()
}

/// Replace every registered global shortcut with `bindings` (action -> accelerator).
/// Returns the actions whose accelerator could not be parsed or claimed by
/// another process, so the settings page can flag them.
pub fn apply(
    app: &AppHandle,
    bindings: &HashMap<String, String>,
    enabled: bool,
) -> Result<Vec<String>, String> {
    let state = app.state::<Arc<AppState>>();
    let previous: Vec<Shortcut> = {
        let list = state.shortcuts.lock().map_err(|error| error.to_string())?;
        list.iter().map(|(shortcut, _)| *shortcut).collect()
    };
    for shortcut in previous {
        let _ = app.global_shortcut().unregister(shortcut);
    }

    // Shortcuts switched off: release every key so other programs get them back.
    if !enabled {
        state
            .shortcuts
            .lock()
            .map_err(|error| error.to_string())?
            .clear();
        return Ok(Vec::new());
    }

    let mut next: Vec<(Shortcut, String)> = Vec::new();
    let mut failed: Vec<String> = Vec::new();
    for action in GLOBAL_ACTIONS {
        let raw = bindings
            .get(action)
            .cloned()
            .unwrap_or_else(|| default_binding(action).to_string());
        let Some(shortcut) = parse_binding(&raw) else {
            eprintln!("Ignoring unsupported shortcut binding for {action}: {raw}");
            failed.push(action.to_string());
            continue;
        };
        if next.iter().any(|(existing, _)| *existing == shortcut) {
            eprintln!("Ignoring duplicate shortcut binding for {action}: {raw}");
            failed.push(action.to_string());
            continue;
        }
        if !app.global_shortcut().is_registered(shortcut) {
            if let Err(error) = app.global_shortcut().register(shortcut) {
                eprintln!("Failed to register global shortcut {raw}: {error}");
                failed.push(action.to_string());
            }
        }
        next.push((shortcut, action.to_string()));
    }

    {
        let mut list = state.shortcuts.lock().map_err(|error| error.to_string())?;
        *list = next;
    }

    if !failed.is_empty() {
        spawn_retry(app.clone());
    }
    Ok(failed)
}

/// Retry the registrations that lost to another process (usually a leftover
/// instance), so the hotkeys come back on their own instead of staying dead.
fn spawn_retry(app: AppHandle) {
    std::thread::spawn(move || {
        for _ in 0..60 {
            std::thread::sleep(Duration::from_secs(3));
            let state = app.state::<Arc<AppState>>();
            let pending: Vec<Shortcut> = match state.shortcuts.lock() {
                Ok(list) => list
                    .iter()
                    .map(|(shortcut, _)| *shortcut)
                    .filter(|shortcut| !app.global_shortcut().is_registered(*shortcut))
                    .collect(),
                Err(_) => return,
            };
            if pending.is_empty() {
                eprintln!("Global shortcuts recovered after contention");
                break;
            }
            for shortcut in pending {
                if let Err(error) = app.global_shortcut().register(shortcut) {
                    eprintln!("Global shortcut still unavailable ({shortcut}): {error}");
                }
            }
        }
    });
}

/// Look up the action bound to a shortcut press.
pub fn action_for(app: &AppHandle, shortcut: &Shortcut) -> Option<String> {
    let state = app.state::<Arc<AppState>>();
    let list = state.shortcuts.lock().ok()?;
    list.iter()
        .find(|(registered, _)| registered == shortcut)
        .map(|(_, action)| action.clone())
}

/// Whether the settings document has shortcuts enabled (default: yes).
pub fn enabled_from_settings(settings: &serde_json::Value) -> bool {
    settings
        .get("shortcutsEnabled")
        .and_then(|value| value.as_bool())
        .unwrap_or(true)
}

/// Read the bindings out of a saved settings document.
pub fn bindings_from_settings(settings: &serde_json::Value) -> HashMap<String, String> {
    let mut bindings = HashMap::new();
    for action in GLOBAL_ACTIONS {
        bindings.insert(action.to_string(), default_binding(action).to_string());
    }
    if let Some(saved) = settings.get("shortcuts").and_then(|value| value.as_object()) {
        for (action, value) in saved {
            if let Some(binding) = value.as_str() {
                if GLOBAL_ACTIONS.contains(&action.as_str()) && !binding.trim().is_empty() {
                    bindings.insert(action.clone(), binding.to_string());
                }
            }
        }
    }
    bindings
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_default_binding_parses() {
        for action in GLOBAL_ACTIONS {
            let binding = default_binding(action);
            assert!(!binding.is_empty(), "{action} needs a default binding");
            assert!(parse_binding(binding).is_some(), "{binding} must parse");
        }
    }

    #[test]
    fn bindings_round_trip_through_display() {
        for binding in ["F3", "Esc", "Ctrl+N", "Ctrl+Shift+B", "Alt+F10"] {
            let parsed = parse_binding(binding).unwrap_or_else(|| panic!("{binding} should parse"));
            let printed = parsed.to_string();
            assert_eq!(
                parse_binding(&printed),
                Some(parsed),
                "{binding} must survive a round trip, printed as {printed}"
            );
        }
    }

    #[test]
    fn reserved_and_invalid_bindings_are_rejected() {
        for binding in ["", "  ", "ArrowLeft", "Ctrl+ArrowUp", "NotARealKey", "Ctrl+"] {
            assert!(parse_binding(binding).is_none(), "{binding} must be rejected");
        }
    }
}
