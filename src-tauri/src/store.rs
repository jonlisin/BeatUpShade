// Settings file IO: the JSON document that lives in the user's local app data.

use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

/// Keys an imported file must contain at least one of to be recognised as ours.
const KNOWN_KEYS: [&str; 14] = [
    "width",
    "height",
    "opacity",
    "position",
    "color",
    "image",
    "presets",
    "presetSort",
    "solidColor",
    "locked",
    "shortcutsEnabled",
    "showRuler",
    "shortcuts",
    "onboardingDone",
];

pub fn settings_file(app: &AppHandle) -> Result<PathBuf, String> {
    let mut directory = app
        .path()
        .app_local_data_dir()
        .map_err(|error| error.to_string())?;
    directory.push("BeatUpShade");
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    directory.push("settings.json");
    Ok(directory)
}

pub fn read_value(app: &AppHandle) -> Result<Option<Value>, String> {
    let path = settings_file(app)?;
    if !path.exists() {
        return Ok(None);
    }
    let contents = fs::read_to_string(&path).map_err(|error| error.to_string())?;
    serde_json::from_str(&contents)
        .map(Some)
        .map_err(|error| error.to_string())
}

/// Write the settings document, keeping the per-machine mini toolbar position
/// when the incoming document does not carry one: that key belongs to the
/// toolbar window, which persists it on its own after a drag.
pub fn write_value(app: &AppHandle, mut settings: Value) -> Result<(), String> {
    let path = settings_file(app)?;
    if path.exists() {
        let contents = fs::read_to_string(&path).map_err(|error| error.to_string())?;
        match serde_json::from_str::<Value>(&contents) {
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

/// Persist only the mini toolbar position.
///
/// The bar is the single writer of this key, and it saves on every drag. Going
/// through the whole-document path would mean the file's copy wins over the
/// caller's (see `write_value`), so a moved bar was never remembered; patching the
/// one key here keeps both invariants: the bar can save, everything else cannot
/// overwrite it.
pub fn save_mini_toolbar_position(app: &AppHandle, x: i32, y: i32) -> Result<(), String> {
    let path = settings_file(app)?;
    let mut settings = if path.exists() {
        match fs::read_to_string(&path).ok().and_then(|contents| serde_json::from_str::<Value>(&contents).ok()) {
            Some(value) => value,
            None => Value::Object(serde_json::Map::new()),
        }
    } else {
        Value::Object(serde_json::Map::new())
    };
    let Some(document) = settings.as_object_mut() else {
        return Err("设置文件格式异常".to_string());
    };
    document.insert(
        "miniToolbarPosition".to_string(),
        serde_json::json!({ "x": x, "y": y }),
    );
    let contents = serde_json::to_vec_pretty(&settings).map_err(|error| error.to_string())?;
    fs::write(path, contents).map_err(|error| error.to_string())
}

/// `(name, width)` pairs of the saved presets, used to build the tray submenu.
pub fn preset_summary(app: &AppHandle) -> Vec<(String, u32)> {
    let Ok(Some(settings)) = read_value(app) else {
        return Vec::new();
    };
    preset_summary_from(&settings)
}

pub fn preset_summary_from(settings: &Value) -> Vec<(String, u32)> {
    let Some(presets) = settings.get("presets").and_then(Value::as_array) else {
        return Vec::new();
    };
    presets
        .iter()
        .filter_map(|preset| {
            let width = preset.get("width")?.as_f64()?.round() as u32;
            let name = preset
                .get("name")
                .and_then(Value::as_str)
                .filter(|name| !name.is_empty())
                .unwrap_or("预设")
                .to_string();
            Some((name, width))
        })
        .collect()
}

/// Copy the live settings to a user-chosen path. The mini toolbar position is
/// machine-specific, so it is stripped to keep the export portable.
pub fn export_to(app: &AppHandle, path: &str) -> Result<(), String> {
    let mut value = read_value(app)?.unwrap_or_else(|| serde_json::json!({}));
    if let Some(object) = value.as_object_mut() {
        object.remove("miniToolbarPosition");
    }
    let contents = serde_json::to_string_pretty(&value).map_err(|error| error.to_string())?;
    fs::write(Path::new(path), contents).map_err(|error| format!("写入文件失败：{error}"))
}

/// Validate and install an exported settings file, backing up the current one.
pub fn import_from(app: &AppHandle, path: &str) -> Result<Value, String> {
    let contents = fs::read_to_string(Path::new(path))
        .map_err(|error| format!("读取文件失败：{error}"))?;
    let mut value: Value = serde_json::from_str(&contents)
        .map_err(|error| format!("配置文件不是有效的 JSON：{error}"))?;
    let Some(object) = value.as_object_mut() else {
        return Err("配置文件格式不正确：顶层应为 JSON 对象".to_string());
    };
    if !KNOWN_KEYS.iter().any(|key| object.contains_key(*key)) {
        return Err("该文件似乎不是 BeatUpShade 的配置文件：缺少宽度、颜色等设置项".to_string());
    }
    object.remove("miniToolbarPosition");
    let target = settings_file(app)?;
    if target.exists() {
        let backup = target.with_file_name("settings.backup.json");
        fs::copy(&target, &backup).map_err(|error| format!("备份当前设置失败：{error}"))?;
    }
    write_value(app, value.clone())?;
    Ok(value)
}
