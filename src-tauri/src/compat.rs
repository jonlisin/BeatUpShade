// Compatibility self-check: the three things that actually break an overlay on
// Windows are missing elevation, an exclusive/borderless fullscreen target, and
// a display whose DPI scaling differs from the one the masks were sized on.

use crate::state::{target_handle, AppState};
use crate::{elevation, platform};
use serde::Serialize;
use tauri::AppHandle;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CompatCheck {
    pub id: String,
    /// `"ok"`, `"warn"` or `"error"`.
    pub level: String,
    pub title: String,
    pub detail: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CompatReport {
    /// Worst level across all checks.
    pub level: String,
    pub checks: Vec<CompatCheck>,
}

fn check(id: &str, level: &str, title: &str, detail: impl Into<String>) -> CompatCheck {
    CompatCheck {
        id: id.to_string(),
        level: level.to_string(),
        title: title.to_string(),
        detail: detail.into(),
    }
}

pub fn run(app: &AppHandle, state: &AppState) -> CompatReport {
    let mut checks: Vec<CompatCheck> = Vec::new();

    // 1. Elevation: the game window outranks an unelevated overlay.
    if elevation::is_elevated() {
        checks.push(check(
            "admin",
            "ok",
            "已以管理员身份运行",
            "挡板可以覆盖游戏窗口，也能在游戏内直接拖动和点选。",
        ));
    } else {
        checks.push(check(
            "admin",
            "warn",
            "当前以普通权限运行",
            "游戏窗口层级高于普通权限程序时，挡板会被盖住、鼠标也点不到。需要时点主窗口右上角「以管理员身份运行」一键提权。",
        ));
    }

    // 2. Target window state.
    let monitors = app.available_monitors().unwrap_or_default();
    let scale = state
        .interaction
        .lock()
        .map(|settings| settings.scale_factor)
        .unwrap_or(1.0);
    match target_handle(state) {
        None => checks.push(check(
            "target",
            "warn",
            "还没有选择目标窗口",
            "先用「点选窗口」或下拉列表选择 audition.exe / BeatWorld.exe，挡板才有跟随对象。",
        )),
        Some(handle) => match platform::window_bounds(handle) {
            None => checks.push(check(
                "target",
                "warn",
                "目标窗口当前不可见",
                "目标窗口可能已最小化、隐藏或关闭；挡板会在窗口重新出现后继续跟随。",
            )),
            Some((left, top, right, bottom)) => {
                let width = right - left;
                let height = bottom - top;
                let center = ((left + right) / 2, (top + bottom) / 2);
                let monitor = monitors.iter().find(|monitor| {
                    let position = monitor.position();
                    let size = monitor.size();
                    center.0 >= position.x
                        && center.0 < position.x + size.width as i32
                        && center.1 >= position.y
                        && center.1 < position.y + size.height as i32
                });
                match monitor {
                    None => checks.push(check(
                        "fullscreen",
                        "warn",
                        "没能定位目标窗口所在显示器",
                        "显示器信息读取失败时，全屏判断和 DPI 校准都会跳过；拖动挡板边缘可手动校准尺寸。",
                    )),
                    Some(monitor) => {
                        let position = monitor.position();
                        let size = monitor.size();
                        let covers_monitor = (width - size.width as i32).abs() <= 2
                            && (height - size.height as i32).abs() <= 2
                            && left <= position.x + 1
                            && top <= position.y + 1;
                        if covers_monitor {
                            checks.push(check(
                                "fullscreen",
                                "warn",
                                "目标窗口疑似全屏或无边框全屏",
                                "独占全屏下挡板窗口无法画在游戏之上，部分游戏还会把自己置顶。建议在游戏里改成窗口化或窗口化全屏模式。",
                            ));
                        } else {
                            checks.push(check(
                                "fullscreen",
                                "ok",
                                "目标窗口为窗口模式",
                                format!("窗口 {} × {}，挡板可以贴合边缘并跟随移动。", width, height),
                            ));
                        }

                        let monitor_scale = monitor.scale_factor();
                        if (monitor_scale - scale as f64).abs() < 0.01 {
                            checks.push(check(
                                "dpi",
                                "ok",
                                "显示器缩放与挡板尺寸一致",
                                format!("当前缩放 {}%。", (monitor_scale * 100.0).round()),
                            ));
                        } else {
                            checks.push(check(
                                "dpi",
                                "warn",
                                "显示器缩放与挡板尺寸不一致",
                                format!(
                                    "目标显示器缩放 {}%，挡板按 {}% 计算，宽度会看起来偏大或偏小。拖动挡板内侧边缘重新校准即可。",
                                    (monitor_scale * 100.0).round(),
                                    (scale as f64 * 100.0).round()
                                ),
                            ));
                        }
                    }
                }
            }
        },
    }

    // 3. Mixed DPI across monitors.
    let mut scales: Vec<i32> = monitors
        .iter()
        .map(|monitor| (monitor.scale_factor() * 100.0).round() as i32)
        .collect();
    scales.sort_unstable();
    scales.dedup();
    if monitors.len() > 1 && scales.len() > 1 {
        let list = scales
            .iter()
            .map(|scale| format!("{scale}%"))
            .collect::<Vec<_>>()
            .join(" / ");
        checks.push(check(
            "monitors",
            "warn",
            "多显示器缩放不一致",
            format!(
                "当前 {} 台显示器缩放为 {}。把游戏窗口拖到另一块屏后，挡板尺寸可能偏差，重新拖一次挡板边缘即可。",
                monitors.len(),
                list
            ),
        ));
    } else if monitors.len() > 1 {
        checks.push(check(
            "monitors",
            "ok",
            &format!("{} 台显示器，缩放一致", monitors.len()),
            "跨屏切换时挡板尺寸保持稳定。",
        ));
    } else {
        checks.push(check(
            "monitors",
            "ok",
            "单显示器环境",
            "没有多显示器缩放差异，无需额外设置。",
        ));
    }

    let level = if checks.iter().any(|item| item.level == "error") {
        "error"
    } else if checks.iter().any(|item| item.level == "warn") {
        "warn"
    } else {
        "ok"
    };

    CompatReport {
        level: level.to_string(),
        checks,
    }
}
