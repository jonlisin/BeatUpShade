// Localised copy for the compatibility self-check.
//
// The backend only reports ids, a stable `variant` key and the numbers to fill
// in, so every sentence is translated here instead of travelling out of Rust as
// fixed Chinese. Anything unrecognised falls back to the text the backend sent.

import type { CompatCheck } from "./compat";
import { t } from "./i18n";

type Copy = {
  title: string;
  detail: string;
};

const COPY: Record<string, Copy> = {
  "admin.ok": {
    title: "已以管理员身份运行",
    detail: "挡板可以覆盖游戏窗口，也能在游戏内直接拖动和点选。",
  },
  "admin.warn": {
    title: "当前以普通权限运行",
    detail: "游戏窗口层级高于普通权限程序时，挡板会被盖住、鼠标也点不到。需要时点击主窗口右上角「以管理员身份重新启动」完成提权。",
  },
  "target.none": {
    title: "尚未选择游戏窗口",
    detail: "请先点选窗口，或在列表中选择 audition.exe / BeatWorld.exe，挡板才能确定跟随对象。",
  },
  "target.hidden": {
    title: "游戏窗口当前不可见",
    detail: "窗口可能已最小化、隐藏或关闭；窗口重新出现后，挡板会继续跟随。",
  },
  "fullscreen.unknown": {
    title: "未能定位游戏窗口所在显示器",
    detail: "显示器信息读取失败时，全屏判断和 DPI 校准都会跳过；拖动挡板边缘可手动校准尺寸。",
  },
  "fullscreen.exclusive": {
    title: "游戏窗口疑似全屏或无边框全屏",
    detail: "独占全屏下挡板无法绘制于游戏之上，部分游戏还会将自身置顶。建议将游戏改为窗口化或窗口化全屏模式。",
  },
  "fullscreen.window": {
    title: "游戏窗口为窗口模式",
    detail: "窗口 {width} × {height}，挡板可以贴合边缘并跟随移动。",
  },
  "dpi.ok": {
    title: "显示器缩放与挡板尺寸一致",
    detail: "当前缩放 {scale}%。",
  },
  "dpi.mismatch": {
    title: "显示器缩放与挡板尺寸不一致",
    detail: "该显示器缩放为 {monitor}%，挡板按 {shade}% 计算，宽度会偏大或偏小。拖动挡板内侧边缘重新校准即可。",
  },
  "monitors.mixed": {
    title: "多显示器缩放不一致",
    detail: "当前 {count} 台显示器缩放不一致（{list}）。切换显示器后挡板尺寸可能偏差，再次拖动挡板边缘校准即可。",
  },
  "monitors.multi": {
    title: "{count} 台显示器，缩放一致",
    detail: "跨屏切换时挡板尺寸保持稳定。",
  },
  "monitors.single": {
    title: "单显示器环境",
    detail: "没有多显示器缩放差异，无需额外设置。",
  },
};

export function compatTitle(check: CompatCheck): string {
  const copy = COPY[check.variant ?? ""];
  return copy ? t(copy.title, check.params) : check.title;
}

export function compatDetail(check: CompatCheck): string {
  const copy = COPY[check.variant ?? ""];
  return copy ? t(copy.detail, check.params) : check.detail;
}
