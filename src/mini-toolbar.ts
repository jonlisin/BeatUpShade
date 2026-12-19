// Mini floating toolbar window: preset shortcuts + width slider. Native DOM, kept as-is.

import { LogicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createSettingsStore } from "./shared/settings-store";
import { sortPresets, type PresetSortMode } from "./shared/settings";
import { installDesktopShell } from "./shared/desktop-shell";
import {
  isTauri,
  listenTauri,
  emitTauri,
  events,
} from "./shared/tauri";

// Mini toolbar: no text selection on its chips, no native context menu.
installDesktopShell();

const root = document.documentElement;
const store = createSettingsStore();
const settings = store.settings;

document.body.classList.add("mini-toolbar-mode");
root.classList.add("mini-toolbar-mode");

let toolbarPositionSaveTimer: ReturnType<typeof setTimeout> | null = null;
let transientSaveTimer: ReturnType<typeof setTimeout> | null = null;

// Preset chips: one row shows at most this many; the rest hide until expanded.
const CHIP_W = 42;
const CHIP_GAP = 5;
const MAX_PER_ROW = 10;
let expanded = false;

function scheduleSettingsPersistence(): void {
  if (transientSaveTimer !== null) clearTimeout(transientSaveTimer);
  transientSaveTimer = setTimeout(() => {
    transientSaveTimer = null;
    store.save();
  }, 180);
}

// --- Preset list -------------------------------------------------------------
function renderMiniPresets(): void {
  const container = document.querySelector<HTMLElement>("#floating-presets");
  if (!container) return;
  const sortButton = document.querySelector<HTMLButtonElement>("#floating-sort-toggle");
  if (sortButton) {
    const descending = settings.presetSort !== "width-ascending";
    sortButton.textContent = descending ? "↓值" : "↑值";
    sortButton.title = descending ? "点击按预设宽度从小到大排序" : "点击按预设宽度从大到小排序";
    sortButton.setAttribute("aria-label", sortButton.title);
  }
  container.replaceChildren();

  settings.presets.forEach((preset, index) => {
    const item = document.createElement("div");
    item.className = "floating-preset-item";
    item.dataset.presetIndex = String(index);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "width-preset";
    button.setAttribute("aria-label", `${preset.name}，${preset.width} 像素`);
    const name = document.createElement("span");
    name.textContent = preset.name || "预设";
    const value = document.createElement("small");
    value.textContent = `${preset.width}px`;
    button.append(name, value);

    let suppressClick = false;
    button.addEventListener("click", () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      if (isTauri) {
        emitTauri(events.presetSelected, { index, width: preset.width }).catch((error: unknown) => {
          console.error("应用宽度预设失败：", error);
        });
      } else {
        settings.width = preset.width;
        store.applyRoot();
        store.save();
        store.broadcast();
      }
    });

    const lock = document.createElement("button");
    lock.type = "button";
    lock.className = "floating-preset-lock";
    lock.classList.toggle("is-locked", preset.positionLocked);
    lock.title = preset.positionLocked ? "解锁此预设位置" : "锁定此预设位置";
    lock.setAttribute("aria-label", lock.title);
    lock.addEventListener("click", (event) => {
      event.stopPropagation();
      preset.positionLocked = !preset.positionLocked;
      store.save();
      store.broadcast();
      renderMiniPresets();
    });

    item.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || preset.positionLocked
        || (event.target instanceof Element && event.target.closest(".floating-preset-lock"))) return;
      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      let dragging = false;
      let hasPointerCapture = false;

      const move = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        if (!dragging && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 5) return;
        if (!dragging) {
          item.setPointerCapture(pointerId);
          hasPointerCapture = true;
        }
        dragging = true;
        item.classList.add("is-dragging");
        const target = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY)
          ?.closest<HTMLElement>(".floating-preset-item");
        container.querySelector(".is-drop-target")?.classList.remove("is-drop-target");
        if (target && target !== item && target.dataset.presetIndex !== undefined) {
          target.classList.add("is-drop-target");
        }
      };

      const stop = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", stop);
        document.removeEventListener("pointercancel", stop);
        if (hasPointerCapture && item.hasPointerCapture(pointerId)) item.releasePointerCapture(pointerId);
        item.classList.remove("is-dragging");
        if (dragging) {
          suppressClick = true;
          setTimeout(() => { suppressClick = false; }, 0);
        }
        const target = document.elementFromPoint(upEvent.clientX, upEvent.clientY)
          ?.closest<HTMLElement>(".floating-preset-item");
        container.querySelector(".is-drop-target")?.classList.remove("is-drop-target");
        if (!dragging || !target || target === item) return;
        const from = Number(item.dataset.presetIndex);
        const to = Number(target.dataset.presetIndex);
        if (
          !Number.isInteger(from) || !Number.isInteger(to)
          || from < 0 || to < 0
          || from >= settings.presets.length || to >= settings.presets.length
          || settings.presets[from].positionLocked || settings.presets[to].positionLocked
        ) return;
        const movablePositions = settings.presets
          .map((preset, position) => preset.positionLocked ? -1 : position)
          .filter((position) => position >= 0);
        const movablePresets = movablePositions.map((position) => settings.presets[position]);
        const fromPosition = movablePositions.indexOf(from);
        const toPosition = movablePositions.indexOf(to);
        if (fromPosition < 0 || toPosition < 0) return;
        const [moved] = movablePresets.splice(fromPosition, 1);
        if (!moved) return;
        movablePresets.splice(toPosition, 0, moved);
        movablePositions.forEach((position, index) => {
          settings.presets[position] = movablePresets[index];
        });
        settings.presetSort = "manual";
        store.save();
        store.broadcast();
        renderMiniPresets();
      };

      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", stop);
      document.addEventListener("pointercancel", stop);
    });

    item.append(button, lock);
    container.append(item);
  });

  layoutPresets(false);
}

// --- Collapse / expand + adaptive height --------------------------------------
function fitWindowToContent(): void {
  if (!isTauri) return;
  const toolbar = document.querySelector<HTMLElement>(".floating-toolbar");
  const main = document.querySelector<HTMLElement>(".floating-toolbar-main");
  const control = document.querySelector<HTMLElement>(".floating-width-control");
  if (!toolbar || !main || !control) return;
  const padTop = 9;
  const padBottom = 10;
  const rowGap = 6;
  const needH = padTop + main.offsetHeight + rowGap + control.offsetHeight + padBottom;
  void (async () => {
    try {
      const win = getCurrentWindow();
      const factor = await win.scaleFactor();
      const size = await win.innerSize();
      const currentH = size.height / factor;
      if (Math.abs(currentH - needH) <= 1) return;
      await win.setSize(new LogicalSize(size.width / factor, Math.max(104, Math.ceil(needH))));
    } catch (error) {
      console.error("自适应悬浮条高度失败：", error);
    }
  })();
}

function layoutPresets(autoFitHeight: boolean): void {
  const container = document.querySelector<HTMLElement>("#floating-presets");
  const toggle = document.querySelector<HTMLButtonElement>("#floating-expand");
  if (!container) return;
  const items = [...container.children] as HTMLElement[];
  const total = items.length;
  const avail = Math.max(0, container.clientWidth);
  const fit = Math.min(MAX_PER_ROW, Math.floor((avail + CHIP_GAP) / (CHIP_W + CHIP_GAP)));
  const visible = expanded ? total : Math.min(total, fit);
  items.forEach((item, index) => {
    item.hidden = index >= visible;
  });
  const overflow = total > fit;
  if (toggle) {
    toggle.hidden = !overflow;
    toggle.textContent = expanded ? "收起" : `+${total - fit}`;
    toggle.title = expanded ? "收起隐藏其余预设" : "展开显示全部预设";
    toggle.setAttribute("aria-label", toggle.title);
  }
  if (autoFitHeight) fitWindowToContent();
}

function syncMiniWidthControl(): void {
  const slider = document.querySelector<HTMLInputElement>("#floating-width");
  const value = document.querySelector<HTMLOutputElement>("#floating-width-value");
  if (slider) slider.value = String(settings.width);
  if (value) value.value = `${settings.width} px`;
}

document.querySelector<HTMLButtonElement>("#floating-sort-toggle")?.addEventListener("click", () => {
  const mode: PresetSortMode = settings.presetSort === "width-descending" ? "width-ascending" : "width-descending";
  settings.presets = sortPresets(settings.presets, mode);
  settings.presetSort = mode;
  store.save();
  store.broadcast();
  renderMiniPresets();
});

document.querySelector<HTMLButtonElement>("#floating-expand")?.addEventListener("click", () => {
  expanded = !expanded;
  layoutPresets(true);
});

const slider = document.querySelector<HTMLInputElement>("#floating-width");
slider?.addEventListener("input", (event) => {
  const next = Number((event.currentTarget as HTMLInputElement).value);
  settings.width = next;
  store.applyRoot();
  store.broadcast();
  scheduleSettingsPersistence();
  if (isTauri) emitTauri(events.temporaryRuler).catch(() => undefined);
  syncMiniWidthControl();
});
slider?.addEventListener("change", (event) => {
  if (isTauri) {
    emitTauri(events.widthControlAdjusted, Number((event.currentTarget as HTMLInputElement).value))
      .catch((error: unknown) => console.error("同步滑块挡板宽度失败：", error));
  }
});

// Persist toolbar window position after it stops moving.
if (isTauri) {
  void getCurrentWindow().onMoved(({ payload }) => {
    settings.miniToolbarPosition = { x: payload.x, y: payload.y };
    if (toolbarPositionSaveTimer !== null) clearTimeout(toolbarPositionSaveTimer);
    toolbarPositionSaveTimer = setTimeout(() => {
      toolbarPositionSaveTimer = null;
      store.save();
      store.broadcast();
    }, 180);
  });
  // Re-fit visible presets and, when expanded, adapt the height to the rows shown.
  void getCurrentWindow().onResized(() => {
    layoutPresets(expanded);
  });
}

// Resize handle — listeners stay on the window so captured pointer moves still reach them.
const resizeHandle = document.querySelector<HTMLElement>("#floating-resize-handle");
if (resizeHandle) {
  resizeHandle.addEventListener("pointerdown", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isTauri) return;

    const handle = event.currentTarget as HTMLElement;
    const pointerId = event.pointerId;
    try {
      const current = getCurrentWindow();
      const factor = await current.scaleFactor();
      const size = await current.innerSize();
      const start = {
        x: event.clientX,
        y: event.clientY,
        width: size.width / factor,
        height: size.height / factor,
      };
      let active = true;
      try {
        handle.setPointerCapture(pointerId);
      } catch {
        /* pointer capture unavailable; window-level listeners still track the drag */
      }

      const applySize = (moveEvent: PointerEvent) => {
        if (!active || moveEvent.pointerId !== pointerId) return;
        void current
          .setSize(
            new LogicalSize(
              Math.max(566, start.width + moveEvent.clientX - start.x),
              Math.max(104, start.height + moveEvent.clientY - start.y),
            ),
          )
          .catch((error: unknown) => console.error("调整迷你悬浮条大小失败：", error));
      };
      const stop = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        active = false;
        window.removeEventListener("pointermove", applySize);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop);
        if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
      };
      window.addEventListener("pointermove", applySize);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop);
    } catch (error) {
      console.error("开始调整迷你悬浮条大小失败：", error);
    }
  });
}

if (isTauri) {
  void listenTauri<typeof settings>(events.settings, (payload) => {
    Object.assign(settings, payload);
    store.applyRoot();
    renderMiniPresets();
    syncMiniWidthControl();
  });
}

void store.load();
renderMiniPresets();
syncMiniWidthControl();
