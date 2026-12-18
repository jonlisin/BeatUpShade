// Mini floating toolbar window: preset shortcuts + width slider. Native DOM, kept as-is.

import { LogicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createSettingsStore } from "./shared/settings-store";
import { sortPresets, type PresetSortMode } from "./shared/settings";
import {
  isTauri,
  listenTauri,
  emitTauri,
  events,
} from "./shared/tauri";

const root = document.documentElement;
const store = createSettingsStore();
const settings = store.settings;

document.body.classList.add("mini-toolbar-mode");
root.classList.add("mini-toolbar-mode");

let toolbarPositionSaveTimer: ReturnType<typeof setTimeout> | null = null;
let transientSaveTimer: ReturnType<typeof setTimeout> | null = null;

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
