import { invoke } from "@tauri-apps/api/core";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

type Settings = {
  height: number;
  width: number;
  opacity: number;
  position: number;
  color: string;
  image: string | null;
  presets: WidthPreset[];
  presetSort: PresetSortMode;
  miniToolbarPosition: MiniToolbarPosition | null;
  solidColor: boolean;
  locked: boolean;
  shortcutsEnabled: boolean;
  showRuler: boolean;
};

type MiniToolbarPosition = {
  x: number;
  y: number;
};

type WidthPreset = {
  name: string;
  width: number;
  usageCount: number;
  positionLocked: boolean;
};

type PresetSortMode = "usage" | "manual" | "width-ascending" | "width-descending";

type TargetWindow = {
  handle: number;
  title: string;
  processName: string;
  isDefault: boolean;
  selected: boolean;
};

type PickerHighlight = {
  left: number;
  top: number;
  width: number;
  height: number;
};

const defaults: Settings = {
  height: 200,
  width: 200,
  opacity: 100,
  position: 69,
  color: "#000000",
  image: null,
  presets: [{ name: "默认", width: 200, usageCount: 0, positionLocked: false }],
  presetSort: "width-descending",
  miniToolbarPosition: null,
  solidColor: false,
  locked: false,
  shortcutsEnabled: true,
  showRuler: false,
};

const isTauri = "__TAURI_INTERNALS__" in window;
const isOverlayWindow = isTauri && getCurrentWindow().label === "overlay";
const isMiniToolbar = isTauri && getCurrentWindow().label === "mini-toolbar";
const root = document.documentElement;
let settings = readSettings();
const status = document.querySelector<HTMLElement>("#status");
let overlayVisible = false;
let targetWindowsInitialized = false;
let presetsExpanded = false;
let selectedMask: string | null = null;
let pendingInteractionAdjusted: { width: number; height: number } | null = null;
let interactionAdjustFrame: number | null = null;
let transientSettingsSaveTimer: ReturnType<typeof setTimeout> | null = null;
if (settings.presetSort === "width-ascending" || settings.presetSort === "width-descending") {
  sortPresets(settings.presetSort);
}

function readSettings(): Settings {
  const saved = localStorage.getItem("beat-up-shade-settings")
    ?? localStorage.getItem("screen-shade-settings");
  if (!saved) return normalizeSettings(null);
  try {
    return normalizeSettings(JSON.parse(saved));
  } catch {
    return normalizeSettings(null);
  }
}

function normalizeSettings(value: unknown): Settings {
  if (!value || typeof value !== "object") {
    return { ...defaults, presets: defaults.presets.map((preset) => ({ ...preset })) };
  }
  const parsed = value as Partial<Settings>;
  const oldBuiltInPresetCount = Array.isArray(parsed.presets)
    && parsed.presets.length >= 10
    && parsed.presets.slice(0, 10).every((item, index) => {
      if (!item || typeof item !== "object") return false;
      const preset = item as Partial<WidthPreset>;
      return preset.name === `预设${index + 1}` && Number(preset.width) === (index + 1) * 50;
    });
  return {
    ...defaults,
    ...parsed,
    height: Math.max(150, Math.min(250, Number(parsed.height) || defaults.height)),
    width: Math.max(20, Math.min(800, Number(parsed.width) || defaults.width)),
    opacity: Math.max(20, Math.min(100, Number(parsed.opacity) || defaults.opacity)),
    position: Math.max(65, Math.min(75, Number(parsed.position) || defaults.position)),
    presets: oldBuiltInPresetCount
      ? [...defaults.presets.map((preset) => ({ ...preset })), ...normalizePresets(parsed.presets?.slice(10))]
      : normalizePresets(parsed.presets),
    presetSort: ["manual", "width-ascending", "width-descending"].includes(String(parsed.presetSort))
      ? parsed.presetSort as PresetSortMode
      : defaults.presetSort,
    miniToolbarPosition: parsed.miniToolbarPosition
      && Number.isFinite(parsed.miniToolbarPosition.x)
      && Number.isFinite(parsed.miniToolbarPosition.y)
      ? { x: parsed.miniToolbarPosition.x, y: parsed.miniToolbarPosition.y }
      : null,
    color: typeof parsed.color === "string" && /^#[\da-f]{6}$/i.test(parsed.color)
      ? parsed.color
      : defaults.color,
    image: typeof parsed.image === "string" && parsed.image.startsWith("data:image/")
      ? parsed.image
      : null,
    showRuler: typeof parsed.showRuler === "boolean" ? parsed.showRuler : defaults.showRuler,
  };
}

function normalizePresets(value: unknown): WidthPreset[] {
  if (!Array.isArray(value)) {
    return defaults.presets.map((preset) => ({ ...preset }));
  }
  return value.slice(0, 30).flatMap((item): WidthPreset[] => {
    if (!item || typeof item !== "object") return [];
    const preset = item as Partial<WidthPreset>;
    const width = Number(preset.width);
    if (!Number.isFinite(width)) return [];
    return [{
      name: typeof preset.name === "string" ? preset.name.slice(0, 24) : "自定义",
      width: Math.round(Math.max(20, Math.min(800, width))),
      usageCount: Math.max(0, Math.floor(Number(preset.usageCount) || 0)),
      positionLocked: preset.positionLocked === true,
    }];
  });
}

function applySettingsToRoot(): void {
  root.style.setProperty("--mask-height", `${settings.height}px`);
  root.style.setProperty("--mask-width", `${settings.width}px`);
  root.style.setProperty("--mask-ruler-position", `calc(${settings.position}% + ${settings.height / 2}px)`);
  root.style.setProperty("--mask-opacity-percent", `${settings.opacity}%`);
  root.style.setProperty("--mask-position", `${settings.position}%`);
  root.style.setProperty("--mask-color", settings.color);
  if (settings.image) {
    root.style.setProperty("--mask-image", `url("${settings.image}")`);
  } else {
    root.style.removeProperty("--mask-image");
  }
  root.classList.toggle("mask-has-image", Boolean(settings.image));
  root.classList.toggle("mask-solid-color", settings.solidColor);
  root.classList.toggle("shade-locked", settings.locked);
  root.classList.toggle("mask-ruler-enabled", settings.showRuler);
}

function saveSettings(): void {
  try {
    localStorage.setItem("beat-up-shade-settings", JSON.stringify(settings));
  } catch (error) {
    showStatus(`设置保存失败：${error instanceof Error ? error.message : String(error)}`);
  }
  if (isTauri) {
    void invoke("save_settings", { settings }).catch((error: unknown) => {
      showStatus(`保存配置文件失败：${error instanceof Error ? error.message : String(error)}`);
    });
  }
  applySettingsToRoot();
  if (isTauri && !isOverlayWindow && !isMiniToolbar) {
    void invoke("set_interaction_settings", {
      width: settings.width,
      height: settings.height,
      position: settings.position,
      locked: settings.locked,
      shortcutsEnabled: settings.shortcutsEnabled,
    }).catch((error: unknown) => {
      showStatus(`同步交互设置失败：${error instanceof Error ? error.message : String(error)}`);
    });
  }
}

function broadcastSettings(): void {
  if (!isTauri) return;
  void emit("shade-settings", settings).catch((error: unknown) => {
    showStatus(`同步设置失败：${error instanceof Error ? error.message : String(error)}`);
  });
}

function showRulerTemporarily(): void {
  if (!isTauri) return;
  void emit("show-temporary-ruler").catch((error: unknown) => {
    showStatus(`显示临时刻度失败：${error instanceof Error ? error.message : String(error)}`);
  });
}

function showStatus(message: string): void {
  if (status) status.textContent = message;
}

function syncOverlayControls(): void {
  const preview = document.querySelector<HTMLElement>("#preview-overlay");
  preview?.classList.toggle("is-visible", overlayVisible);
  const toggle = document.querySelector<HTMLButtonElement>("#quick-toggle-shade");
  if (toggle) {
    toggle.textContent = overlayVisible ? "隐藏挡板" : "显示挡板";
    toggle.setAttribute("aria-label", toggle.textContent);
    toggle.setAttribute("aria-pressed", String(overlayVisible));
  }
}

async function setOverlayVisible(visible: boolean): Promise<void> {
  try {
    if (isTauri) {
      await invoke("set_overlay_visible", { visible });
    }
    overlayVisible = visible;
    syncOverlayControls();
    if (!visible) selectedMask = null;
    showStatus(visible ? "挡板已显示" : "挡板已隐藏");
  } catch (error) {
    showStatus(`挡板操作失败：${error instanceof Error ? error.message : String(error)}`);
  }
}

function setOverlaySettings(next: Partial<Settings>, persist = true): void {
  Object.assign(settings, next);
  if (persist) {
    saveSettings();
  } else {
    applySettingsToRoot();
  }
  syncControls();
  broadcastSettings();
}

function scheduleSettingsPersistence(): void {
  if (transientSettingsSaveTimer !== null) clearTimeout(transientSettingsSaveTimer);
  transientSettingsSaveTimer = setTimeout(() => {
    transientSettingsSaveTimer = null;
    saveSettings();
  }, 180);
}

function persistSettingsImmediately(): void {
  if (transientSettingsSaveTimer !== null) {
    clearTimeout(transientSettingsSaveTimer);
    transientSettingsSaveTimer = null;
  }
  saveSettings();
}

function queueInteractionAdjusted(payload: { width: number; height: number }): void {
  pendingInteractionAdjusted = payload;
  if (interactionAdjustFrame === null) {
    interactionAdjustFrame = requestAnimationFrame(() => {
      interactionAdjustFrame = null;
      const next = pendingInteractionAdjusted;
      pendingInteractionAdjusted = null;
      if (!next) return;
      setOverlaySettings(next, false);
      scheduleSettingsPersistence();
    });
  }
}

async function loadTargetWindows(): Promise<void> {
  const selector = document.querySelector<HTMLSelectElement>("#target-window");
  if (!selector || !isTauri) return;
  try {
    const windows = await invoke<TargetWindow[]>("list_target_windows");
    const selected = windows.find((item) => item.selected);
    if (!targetWindowsInitialized) {
      overlayVisible = Boolean(selected);
      targetWindowsInitialized = true;
    }
    syncOverlayControls();
    selector.replaceChildren(new Option("选择目标窗口…", ""));
    for (const item of windows) {
      const option = new Option(
        `${item.isDefault ? "★ " : ""}${item.title || "无标题窗口"} — ${item.processName || "未知进程"}`,
        String(item.handle),
      );
      option.selected = item.selected;
      selector.add(option);
    }
    if (selected) {
      showStatus(`正在跟随：${selected.title || selected.processName || "无标题窗口"}`);
    } else if (windows.length === 0) {
      showStatus("未发现可用窗口；启动目标程序后刷新列表");
    }
  } catch (error) {
    showStatus(`读取窗口列表失败：${error instanceof Error ? error.message : String(error)}`);
  }
}

function applyAction(action: string): void {
  switch (action) {
    case "toggle-overlay":
      void setOverlayVisible(!overlayVisible);
      break;
    case "minimize-width":
      setOverlaySettings({ width: 20 });
      showStatus("挡板宽度已缩至最短：20 px");
      break;
    case "increase-height":
      if (selectedMask && !settings.locked) setOverlaySettings({ height: Math.min(250, settings.height + 1) });
      break;
    case "decrease-height":
      if (selectedMask && !settings.locked) setOverlaySettings({ height: Math.max(150, settings.height - 1) });
      break;
    case "increase-width":
      if (selectedMask && !settings.locked) setOverlaySettings({ width: Math.min(800, settings.width + 1) });
      break;
    case "decrease-width":
      if (selectedMask && !settings.locked) setOverlaySettings({ width: Math.max(20, settings.width - 1) });
      break;
    case "toggle-lock":
      setOverlaySettings({ locked: !settings.locked });
      break;
    case "toggle-mini-toolbar":
      if (isTauri) void invoke("toggle_mini_toolbar");
      break;
    case "add-preset":
      openPresetDialog();
      break;
  }
}

function initializeNavigation(): void {
  const pageTabs = [...document.querySelectorAll<HTMLButtonElement>("[data-page-tab]")];
  const pagePanels = [...document.querySelectorAll<HTMLElement>("[data-page-panel]")];
  const activePage = pageTabs.find((tab) => tab.getAttribute("aria-selected") === "true")?.dataset.pageTab;
  for (const panel of pagePanels) {
    const active = panel.dataset.pagePanel === activePage;
    panel.hidden = false;
    panel.classList.toggle("is-active", active);
    panel.setAttribute("aria-hidden", String(!active));
  }
  for (const tab of pageTabs) {
    tab.addEventListener("click", () => {
      const page = tab.dataset.pageTab;
      if (!page) return;
      for (const candidate of pageTabs) {
        const selected = candidate === tab;
        candidate.classList.toggle("is-active", selected);
        candidate.setAttribute("aria-selected", String(selected));
        candidate.tabIndex = selected ? 0 : -1;
      }
      for (const panel of pagePanels) {
        const active = panel.dataset.pagePanel === page;
        panel.classList.toggle("is-active", active);
        panel.setAttribute("aria-hidden", String(!active));
      }
    });
  }

  const subTabs = [...document.querySelectorAll<HTMLButtonElement>("[data-subtab]")];
  const subPanels = [...document.querySelectorAll<HTMLElement>("[data-subpanel]")];
  const activeSubpage = subTabs.find((tab) => tab.getAttribute("aria-selected") === "true")?.dataset.subtab;
  for (const panel of subPanels) {
    const active = panel.dataset.subpanel === activeSubpage;
    panel.hidden = false;
    panel.classList.toggle("is-active", active);
    panel.setAttribute("aria-hidden", String(!active));
  }
  for (const tab of subTabs) {
    tab.addEventListener("click", () => {
      const page = tab.dataset.subtab;
      if (!page) return;
      for (const candidate of subTabs) {
        const selected = candidate === tab;
        candidate.classList.toggle("is-active", selected);
        candidate.setAttribute("aria-selected", String(selected));
        candidate.tabIndex = selected ? 0 : -1;
      }
      for (const panel of subPanels) {
        const active = panel.dataset.subpanel === page;
        panel.classList.toggle("is-active", active);
        panel.setAttribute("aria-hidden", String(!active));
      }
    });
  }
}

function renderSettings(): void {
  const height = document.querySelector<HTMLInputElement>("#height");
  const position = document.querySelector<HTMLInputElement>("#position");
  const color = document.querySelector<HTMLInputElement>("#band-color");
  const image = document.querySelector<HTMLInputElement>("#mask-image");
  const solidColor = document.querySelector<HTMLInputElement>("#solid-color-enabled");
  const locked = document.querySelector<HTMLInputElement>("#lock-enabled");
  const shortcuts = document.querySelector<HTMLInputElement>("#shortcuts-enabled");
  const showRuler = document.querySelector<HTMLInputElement>("#ruler-enabled");
  const widthControls = [...document.querySelectorAll<HTMLInputElement>("[data-width-control]")];
  const widthValues = [...document.querySelectorAll<HTMLElement>("[data-width-value]")];
  const opacityControls = [...document.querySelectorAll<HTMLInputElement>("[data-opacity-control]")];
  const opacityValues = [...document.querySelectorAll<HTMLElement>("[data-opacity-value]")];
  const heightValue = document.querySelector<HTMLElement>("#height-value");
  const positionValue = document.querySelector<HTMLElement>("#position-value");

  for (const width of widthControls) {
    width.value = String(settings.width);
    width.addEventListener("input", () => {
      setOverlaySettings({ width: Number(width.value) }, false);
      scheduleSettingsPersistence();
      showRulerTemporarily();
    });
    width.addEventListener("change", persistSettingsImmediately);
  }
  for (const value of widthValues) value.textContent = `${settings.width} px`;
  for (const opacity of opacityControls) {
    opacity.value = String(settings.opacity);
    opacity.addEventListener("input", () => {
      setOverlaySettings({ opacity: Number(opacity.value) });
    });
  }
  for (const value of opacityValues) value.textContent = `${settings.opacity}%`;
  if (height) {
    height.value = String(settings.height);
    if (heightValue) heightValue.textContent = `${settings.height} px`;
    height.addEventListener("input", () => {
      setOverlaySettings({ height: Math.max(150, Math.min(250, Number(height.value))) });
      if (heightValue) heightValue.textContent = `${height.value} px`;
    });
  }
  if (position) {
    position.value = String(settings.position);
    if (positionValue) positionValue.textContent = `${settings.position}%`;
    position.disabled = settings.locked;
    position.addEventListener("input", () => {
      setOverlaySettings({ position: Number(position.value) });
      if (positionValue) positionValue.textContent = `${position.value}%`;
    });
  }
  if (color) {
    color.value = settings.color;
    color.addEventListener("input", () => setOverlaySettings({ color: color.value }));
  }
  if (image) {
    image.addEventListener("change", () => {
      const file = image.files?.[0];
      if (!file) return;
      const allowedTypes = [
        "image/png",
        "image/svg+xml",
        "image/jpeg",
        "image/webp",
        "image/gif",
        "image/bmp",
      ];
      if (!allowedTypes.includes(file.type)) {
        showStatus("请选择 PNG、SVG、JPEG、WebP、GIF 或 BMP 图片");
        image.value = "";
        return;
      }
      if (file.size > 1_500_000) {
        showStatus("图片过大，请选择小于 1.5 MB 的文件");
        image.value = "";
        return;
      }
      const reader = new FileReader();
      reader.addEventListener("load", () => {
        if (typeof reader.result === "string") {
          setOverlaySettings({ image: reader.result });
          showStatus(`已使用背景图片：${file.name}`);
        }
      });
      reader.addEventListener("error", () => showStatus("读取背景图片失败"));
      reader.readAsDataURL(file);
    });
  }
  document.querySelector("#clear-image")?.addEventListener("click", () => {
    if (image) image.value = "";
    setOverlaySettings({ image: null });
    showStatus("已移除背景图片");
  });
  if (solidColor) {
    solidColor.checked = settings.solidColor;
    solidColor.addEventListener("change", () => setOverlaySettings({ solidColor: solidColor.checked }));
  }
  if (locked) {
    locked.checked = settings.locked;
    locked.addEventListener("change", () => setOverlaySettings({ locked: locked.checked }));
  }
  if (shortcuts) {
    shortcuts.checked = settings.shortcutsEnabled;
    shortcuts.addEventListener("change", () => {
      setOverlaySettings({ shortcutsEnabled: shortcuts.checked });
    });
  }
  if (showRuler) {
    showRuler.checked = settings.showRuler;
    showRuler.addEventListener("change", () => setOverlaySettings({ showRuler: showRuler.checked }));
  }
  renderWidthPresets();

  document.querySelector("#show-shade")?.addEventListener("click", () => void setOverlayVisible(true));
  document.querySelector("#hide-shade")?.addEventListener("click", () => void setOverlayVisible(false));
  document.querySelector("#quick-toggle-shade")?.addEventListener("click", () => {
    void setOverlayVisible(!overlayVisible);
  });
  syncOverlayControls();
  document.querySelector("#toggle-mini-toolbar")?.addEventListener("click", () => applyAction("toggle-mini-toolbar"));
  document.querySelector("#refresh-windows")?.addEventListener("click", () => void loadTargetWindows());
  document.querySelector("#pick-window")?.addEventListener("click", async () => {
    try {
      await invoke("start_window_picker");
      showStatus("请直接点击要跟随的运行中窗口");
    } catch (error) {
      showStatus(`启动窗口点选失败：${error instanceof Error ? error.message : String(error)}`);
    }
  });
  document.querySelector<HTMLSelectElement>("#target-window")?.addEventListener("change", async (event) => {
    const value = (event.currentTarget as HTMLSelectElement).value;
    try {
      await invoke("select_target_window", { handle: value ? Number(value) : null });
      overlayVisible = Boolean(value);
      syncOverlayControls();
      await loadTargetWindows();
      if (!value) {
        overlayVisible = false;
        syncOverlayControls();
        showStatus("已取消目标窗口");
      }
    } catch (error) {
      showStatus(`设置目标窗口失败：${error instanceof Error ? error.message : String(error)}`);
      await loadTargetWindows();
    }
  });
  document.querySelector("#reset-settings")?.addEventListener("click", () => {
    setOverlaySettings({
      width: defaults.width,
      height: defaults.height,
      position: defaults.position,
    });
    showStatus("设置已恢复默认值");
  });
  void loadTargetWindows();
}

function syncControls(): void {
  const widthControls = [...document.querySelectorAll<HTMLInputElement>("[data-width-control]")];
  const widthValues = [...document.querySelectorAll<HTMLElement>("[data-width-value]")];
  const opacityControls = [...document.querySelectorAll<HTMLInputElement>("[data-opacity-control]")];
  const opacityValues = [...document.querySelectorAll<HTMLElement>("[data-opacity-value]")];
  const height = document.querySelector<HTMLInputElement>("#height");
  const heightValue = document.querySelector<HTMLElement>("#height-value");
  const position = document.querySelector<HTMLInputElement>("#position");
  const positionValue = document.querySelector<HTMLElement>("#position-value");
  const color = document.querySelector<HTMLInputElement>("#band-color");
  const solidColor = document.querySelector<HTMLInputElement>("#solid-color-enabled");
  const locked = document.querySelector<HTMLInputElement>("#lock-enabled");
  const shortcuts = document.querySelector<HTMLInputElement>("#shortcuts-enabled");
  const showRuler = document.querySelector<HTMLInputElement>("#ruler-enabled");
  for (const width of widthControls) width.value = String(settings.width);
  for (const value of widthValues) value.textContent = `${settings.width} px`;
  for (const opacity of opacityControls) opacity.value = String(settings.opacity);
  for (const value of opacityValues) value.textContent = `${settings.opacity}%`;
  if (height) height.value = String(settings.height);
  if (heightValue) heightValue.textContent = `${settings.height} px`;
  if (position) {
    position.value = String(settings.position);
    position.disabled = settings.locked;
  }
  if (positionValue) positionValue.textContent = `${settings.position}%`;
  if (color) color.value = settings.color;
  if (solidColor) solidColor.checked = settings.solidColor;
  if (locked) locked.checked = settings.locked;
  if (shortcuts) shortcuts.checked = settings.shortcutsEnabled;
  if (showRuler) showRuler.checked = settings.showRuler;
}

function renderWidthPresets(): void {
  const buttons = document.querySelector<HTMLElement>("#width-presets");
  const editor = document.querySelector<HTMLElement>("#preset-editor");
  const expand = document.querySelector<HTMLButtonElement>("#expand-presets");
  const add = document.querySelector<HTMLButtonElement>("#add-preset");
  if (!buttons || !editor || !expand || !add) return;
  const activeNameInput = document.activeElement instanceof HTMLInputElement
    && document.activeElement.dataset.presetField === "name"
    ? document.activeElement
    : null;
  const activeIndex = activeNameInput?.dataset.presetIndex;
  const selectionStart = activeNameInput?.selectionStart;
  const selectionEnd = activeNameInput?.selectionEnd;

  buttons.replaceChildren();
  settings.presets.forEach((preset, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "width-preset";
    const name = document.createElement("span");
    name.textContent = preset.name || "预设";
    const value = document.createElement("small");
    value.textContent = `${preset.width}px`;
    button.append(name, value);
    button.title = `${preset.name || "预设"}：${preset.width} px`;
    button.setAttribute("aria-label", `应用${preset.name || "预设"}，宽度 ${preset.width} 像素`);
    button.hidden = !presetsExpanded && index >= 10;
    button.addEventListener("click", () => {
      setOverlaySettings({ width: preset.width });
      showRulerTemporarily();
      recordPresetUse(index);
      showStatus(`已应用预设“${preset.name || "未命名"}”：${preset.width} px`);
    });
    buttons.append(button);
  });

  editor.replaceChildren();
  settings.presets.forEach((preset, index) => {
    const row = document.createElement("div");
    row.className = "preset-editor-row";
    row.innerHTML = `
      <label>名称<input type="text" maxlength="24" value="${escapeHtml(preset.name)}" data-preset-index="${index}" data-preset-field="name" aria-label="预设${index + 1}名称"></label>
      <label>宽度（px）<input type="number" min="20" max="800" step="1" value="${preset.width}" data-preset-index="${index}" data-preset-field="width" aria-label="预设${index + 1}宽度"></label>
      <button class="button button-light preset-delete" type="button" data-preset-delete="${index}" aria-label="删除预设${index + 1}">删除</button>
    `;
    editor.append(row);
  });
  if (activeIndex !== undefined) {
    const nameInput = editor.querySelector<HTMLInputElement>(
      `input[data-preset-index="${activeIndex}"][data-preset-field="name"]`,
    );
    if (nameInput) {
      nameInput.focus();
      if (typeof selectionStart === "number" && typeof selectionEnd === "number") {
        nameInput.setSelectionRange(selectionStart, selectionEnd);
      }
    }
  }

  expand.hidden = settings.presets.length <= 10;
  expand.textContent = presetsExpanded ? "收起" : `展开（${settings.presets.length}）`;
  add.disabled = settings.presets.length >= 30;
}

function sortPresets(mode: PresetSortMode): void {
  const unlocked = settings.presets.filter((preset) => !preset.positionLocked);
  if (mode === "usage") {
    unlocked.sort((a, b) => b.usageCount - a.usageCount);
  } else if (mode === "width-ascending") {
    unlocked.sort((a, b) => a.width - b.width);
  } else if (mode === "width-descending") {
    unlocked.sort((a, b) => b.width - a.width);
  }
  let nextIndex = 0;
  settings.presets = settings.presets.map((preset) => (
    preset.positionLocked ? preset : unlocked[nextIndex++]
  ));
  settings.presetSort = mode;
}

function recordPresetUse(index: number): void {
  const preset = settings.presets[index];
  if (!preset) return;
  preset.usageCount += 1;
  if (settings.presetSort === "usage") sortPresets("usage");
  saveSettings();
  broadcastSettings();
}

function openPresetDialog(): void {
  const dialog = document.querySelector<HTMLDialogElement>("#preset-dialog");
  const presetSelect = document.querySelector<HTMLSelectElement>("#preset-target");
  const nameInput = document.querySelector<HTMLInputElement>("#preset-name");
  const widthInput = document.querySelector<HTMLInputElement>("#preset-width");
  if (!dialog || !presetSelect || !nameInput || !widthInput) return;

  presetSelect.replaceChildren();
  if (settings.presets.length < 30) presetSelect.add(new Option("新增预设", "new"));
  settings.presets.forEach((preset, index) => {
    presetSelect.add(new Option(`覆盖：${preset.name || "未命名"}（${preset.width} px）`, String(index)));
  });
  presetSelect.value = settings.presets.length < 30 ? "new" : "0";
  nameInput.value = "";
  widthInput.value = String(settings.width);
  const updateName = () => {
    if (presetSelect.value === "new") {
      nameInput.value = `预设${settings.presets.length + 1}`;
    } else {
      nameInput.value = settings.presets[Number(presetSelect.value)]?.name ?? "";
    }
  };
  presetSelect.onchange = updateName;
  updateName();
  if (!dialog.open) dialog.showModal();
  nameInput.focus();
  nameInput.select();
}

document.querySelector<HTMLFormElement>("#preset-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const presetSelect = document.querySelector<HTMLSelectElement>("#preset-target");
  const nameInput = document.querySelector<HTMLInputElement>("#preset-name");
  const widthInput = document.querySelector<HTMLInputElement>("#preset-width");
  const dialog = document.querySelector<HTMLDialogElement>("#preset-dialog");
  if (!presetSelect || !nameInput || !widthInput || !dialog) return;
  const name = nameInput.value.trim().slice(0, 24);
  const width = Number(widthInput.value);
  if (!name || !Number.isFinite(width) || width < 20 || width > 800) return;
  if (presetSelect.value === "new") {
    if (settings.presets.length >= 30) return;
    settings.presets.push({
      name,
      width: Math.round(width),
      usageCount: 0,
      positionLocked: false,
    });
  } else {
    const index = Number(presetSelect.value);
    const existing = settings.presets[index];
    if (!existing) return;
    settings.presets[index] = {
      name,
      width: Math.round(width),
      usageCount: existing.usageCount,
      positionLocked: existing.positionLocked,
    };
  }
  presetsExpanded = settings.presets.length > 10;
  saveSettings();
  broadcastSettings();
  renderWidthPresets();
  dialog.close();
});
document.querySelector("#cancel-preset")?.addEventListener("click", () => {
  document.querySelector<HTMLDialogElement>("#preset-dialog")?.close();
});

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

document.querySelector("#expand-presets")?.addEventListener("click", () => {
  presetsExpanded = !presetsExpanded;
  renderWidthPresets();
});
document.querySelector("#add-preset")?.addEventListener("click", () => {
  openPresetDialog();
});
document.querySelector("#preset-editor")?.addEventListener("input", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const index = Number(input.dataset.presetIndex);
  const field = input.dataset.presetField;
  const preset = settings.presets[index];
  if (!preset || field !== "name") return;
  preset.name = input.value.slice(0, 24);
  saveSettings();
  broadcastSettings();
  const button = document.querySelector<HTMLButtonElement>(`#width-presets button:nth-child(${index + 1})`);
  if (button) {
    const name = button.querySelector("span");
    if (name) name.textContent = preset.name || "预设";
    button.title = `${preset.name || "预设"}：${preset.width} px`;
    button.setAttribute("aria-label", `应用${preset.name || "预设"}，宽度 ${preset.width} 像素`);
  }
});
document.querySelector("#preset-editor")?.addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.dataset.presetField !== "width") return;
  const preset = settings.presets[Number(input.dataset.presetIndex)];
  if (!preset) return;
  preset.width = Math.round(Math.max(20, Math.min(800, Number(input.value) || preset.width)));
  input.value = String(preset.width);
  saveSettings();
  broadcastSettings();
  const button = document.querySelector<HTMLButtonElement>(
    `#width-presets button:nth-child(${Number(input.dataset.presetIndex) + 1})`,
  );
  if (button) {
    const value = button.querySelector("small");
    if (value) value.textContent = `${preset.width}px`;
    button.title = `${preset.name || "预设"}：${preset.width} px`;
    button.setAttribute("aria-label", `应用${preset.name || "预设"}，宽度 ${preset.width} 像素`);
  }
});
document.querySelector("#preset-editor")?.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const button = target.closest<HTMLButtonElement>("[data-preset-delete]");
  if (!button) return;
  settings.presets.splice(Number(button.dataset.presetDelete), 1);
  saveSettings();
  broadcastSettings();
  renderWidthPresets();
});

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
        void emit("width-preset-selected", { index, width: preset.width }).catch((error: unknown) => {
          showStatus(`应用宽度预设失败：${error instanceof Error ? error.message : String(error)}`);
        });
      } else {
        setOverlaySettings({ width: preset.width });
        recordPresetUse(index);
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
      saveSettings();
      broadcastSettings();
      renderMiniPresets();
    });
    item.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || preset.positionLocked || (event.target instanceof Element && event.target.closest(".floating-preset-lock"))) return;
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
          setTimeout(() => {
            suppressClick = false;
          }, 0);
        }
        const target = document.elementFromPoint(upEvent.clientX, upEvent.clientY)
          ?.closest<HTMLElement>(".floating-preset-item");
        container.querySelector(".is-drop-target")?.classList.remove("is-drop-target");
        if (!dragging || !target || target === item) return;
        const from = Number(item.dataset.presetIndex);
        const to = Number(target.dataset.presetIndex);
        if (
          !Number.isInteger(from)
          || !Number.isInteger(to)
          || from < 0
          || to < 0
          || from >= settings.presets.length
          || to >= settings.presets.length
          || settings.presets[from].positionLocked
          || settings.presets[to].positionLocked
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
        saveSettings();
        broadcastSettings();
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

document.querySelector("#floating-sort-toggle")?.addEventListener("click", () => {
  const mode = settings.presetSort === "width-descending" ? "width-ascending" : "width-descending";
  sortPresets(mode);
  saveSettings();
  broadcastSettings();
  renderMiniPresets();
});

function syncMiniWidthControl(): void {
  const slider = document.querySelector<HTMLInputElement>("#floating-width");
  const value = document.querySelector<HTMLOutputElement>("#floating-width-value");
  if (slider) slider.value = String(settings.width);
  if (value) value.value = `${settings.width} px`;
}

async function initializeSettingsPersistence(): Promise<void> {
  if (!isTauri) {
    saveSettings();
    return;
  }
  try {
    const saved = await invoke<Settings | null>("load_settings");
    if (saved) {
      const currentToolbarPosition = settings.miniToolbarPosition;
      settings = normalizeSettings(saved);
      if (isMiniToolbar && currentToolbarPosition) {
        settings.miniToolbarPosition = currentToolbarPosition;
      }
      if (settings.presetSort === "width-ascending" || settings.presetSort === "width-descending") {
        sortPresets(settings.presetSort);
      }
      localStorage.setItem("beat-up-shade-settings", JSON.stringify(settings));
    }
  } catch (error) {
    showStatus(`读取配置文件失败：${error instanceof Error ? error.message : String(error)}`);
  }
  saveSettings();
  broadcastSettings();
  syncControls();
  renderWidthPresets();
}

void initializeSettingsPersistence();

if (isOverlayWindow) {
  document.body.classList.add("overlay-mode");
  root.classList.add("overlay-mode");
  const syncOverlayScaleFactor = (scaleFactor: number) => {
    void invoke("set_overlay_scale_factor", { scaleFactor }).catch((error: unknown) => {
      console.error(`同步挡板缩放比例失败：${error instanceof Error ? error.message : String(error)}`);
    });
  };
  void getCurrentWindow().scaleFactor().then(syncOverlayScaleFactor).catch((error: unknown) => {
    console.error(`读取挡板缩放比例失败：${error instanceof Error ? error.message : String(error)}`);
  });
  void getCurrentWindow().onScaleChanged(({ payload }) => {
    syncOverlayScaleFactor(payload.scaleFactor);
  });
  let pickerScaleFactor: number | null = null;
  let pendingPickerHighlight: PickerHighlight | null = null;
  let temporaryRulerTimer: ReturnType<typeof setTimeout> | null = null;
  const pickerHighlight = document.querySelector<HTMLElement>("#window-picker-highlight");
  const renderPickerHighlight = () => {
    if (!pickerHighlight || !pendingPickerHighlight || pickerScaleFactor === null) return;
    pickerHighlight.hidden = false;
    pickerHighlight.style.left = `${pendingPickerHighlight.left / pickerScaleFactor}px`;
    pickerHighlight.style.top = `${pendingPickerHighlight.top / pickerScaleFactor}px`;
    pickerHighlight.style.width = `${pendingPickerHighlight.width / pickerScaleFactor}px`;
    pickerHighlight.style.height = `${pendingPickerHighlight.height / pickerScaleFactor}px`;
  };
  const reportMaskDragging = (dragging: boolean) => {
    void invoke("set_mask_dragging", { dragging }).catch((error: unknown) => {
      console.error(`同步挡板拖拽状态失败：${error instanceof Error ? error.message : String(error)}`);
    });
  };
  for (const mask of document.querySelectorAll<HTMLElement>(".screen-overlay .shade-mask")) {
    const side = mask.classList.contains("shade-mask-left") ? "left" : "right";
    const resizeHandle = mask.querySelector<HTMLElement>(".shade-resize-handle");
    mask.addEventListener("pointerdown", (event) => {
      if (event.target instanceof Element && event.target.closest(".shade-resize-handle")) return;
      if (settings.locked) return;
      void emit("mask-selected", side).catch((error: unknown) => {
        console.error(`选中挡板失败：${error instanceof Error ? error.message : String(error)}`);
      });
    });
    resizeHandle?.addEventListener("pointerdown", (event) => {
      if (settings.locked) return;
      event.preventDefault();
      event.stopPropagation();
      selectedMask = side;
      root.classList.toggle("mask-selected-left", side === "left");
      root.classList.toggle("mask-selected-right", side === "right");
      void emit("mask-selected", side).catch((error: unknown) => {
        console.error(`选中挡板失败：${error instanceof Error ? error.message : String(error)}`);
      });
      reportMaskDragging(true);

      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startWidth = settings.width;
      let lastWidth = startWidth;
      let pendingWidth: number | null = null;
      let resizeFrame: number | null = null;
      const emitPendingWidth = () => {
        resizeFrame = null;
        if (pendingWidth === null) return;
        const width = pendingWidth;
        pendingWidth = null;
        settings.width = width;
        root.style.setProperty("--mask-width", `${width}px`);
        void emit("mask-width-dragged", { side, width }).catch((error: unknown) => {
          console.error(`同步挡板宽度失败：${error instanceof Error ? error.message : String(error)}`);
        });
      };
      try {
        resizeHandle?.setPointerCapture(pointerId);
      } catch (error) {
        console.error(`捕获挡板拖拽指针失败：${error instanceof Error ? error.message : String(error)}`);
      }
      const resize = (moveEvent: PointerEvent) => {
        if (settings.locked || moveEvent.pointerId !== pointerId) return;
        const direction = side === "left" ? 1 : -1;
        const width = Math.round(Math.max(20, Math.min(800, startWidth + (moveEvent.clientX - startX) * direction)));
        if (width === lastWidth) return;
        lastWidth = width;
        pendingWidth = width;
        if (resizeFrame === null) resizeFrame = requestAnimationFrame(emitPendingWidth);
      };
      const stopDragging = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        if (resizeFrame !== null) {
          cancelAnimationFrame(resizeFrame);
          emitPendingWidth();
        }
        resizeHandle?.removeEventListener("pointermove", resize);
        resizeHandle?.removeEventListener("pointerup", stopDragging);
        resizeHandle?.removeEventListener("pointercancel", stopDragging);
        if (resizeHandle?.hasPointerCapture(pointerId)) resizeHandle.releasePointerCapture(pointerId);
        void emit("mask-width-drag-finished", { side, width: lastWidth }).catch((error: unknown) => {
          console.error(`保存挡板宽度失败：${error instanceof Error ? error.message : String(error)}`);
        });
        reportMaskDragging(false);
      };
      resizeHandle?.addEventListener("pointermove", resize);
      resizeHandle?.addEventListener("pointerup", stopDragging);
      resizeHandle?.addEventListener("pointercancel", stopDragging);
    });
  }
  void listen<Settings>("shade-settings", ({ payload }) => {
    Object.assign(settings, payload);
    applySettingsToRoot();
  });
  void listen<string | null>("mask-selected", ({ payload }) => {
    root.classList.toggle("mask-selected-left", payload === "left");
    root.classList.toggle("mask-selected-right", payload === "right");
  });
  void listen<void>("show-temporary-ruler", () => {
    root.classList.add("mask-ruler-temporary");
    if (temporaryRulerTimer !== null) clearTimeout(temporaryRulerTimer);
    temporaryRulerTimer = setTimeout(() => {
      root.classList.remove("mask-ruler-temporary");
      temporaryRulerTimer = null;
    }, 3000);
  });
  void listen<boolean>("window-picker-mode", ({ payload }) => {
    root.classList.toggle("window-picker-active", payload);
    root.classList.remove("window-picker-has-highlight");
    if (payload) {
      pickerScaleFactor = null;
      void getCurrentWindow().scaleFactor().then((factor) => {
        pickerScaleFactor = factor;
        renderPickerHighlight();
      }).catch((error: unknown) => {
        console.error(`读取窗口缩放比例失败：${error instanceof Error ? error.message : String(error)}`);
      });
    } else {
      pickerScaleFactor = null;
      pendingPickerHighlight = null;
      if (pickerHighlight) pickerHighlight.hidden = true;
    }
  });
  void listen<PickerHighlight | null>("window-picker-highlight", ({ payload }) => {
    pendingPickerHighlight = payload;
    root.classList.toggle("window-picker-has-highlight", Boolean(payload));
    if (!payload) {
      if (pickerHighlight) pickerHighlight.hidden = true;
      return;
    }
    renderPickerHighlight();
  });
} else if (isMiniToolbar) {
  document.body.classList.add("mini-toolbar-mode");
  root.classList.add("mini-toolbar-mode");
  renderMiniPresets();
  syncMiniWidthControl();
  document.querySelector<HTMLInputElement>("#floating-width")?.addEventListener("input", (event) => {
    const slider = event.currentTarget as HTMLInputElement;
    setOverlaySettings({ width: Number(slider.value) }, false);
    scheduleSettingsPersistence();
    showRulerTemporarily();
    syncMiniWidthControl();
  });
  document.querySelector<HTMLInputElement>("#floating-width")?.addEventListener("change", (event) => {
    void emit("width-control-adjusted", Number((event.currentTarget as HTMLInputElement).value)).catch((error: unknown) => {
      console.error(`同步滑块挡板宽度失败：${error instanceof Error ? error.message : String(error)}`);
    });
  });
  let toolbarPositionSaveTimer: ReturnType<typeof setTimeout> | null = null;
  void getCurrentWindow().onMoved(({ payload }) => {
    settings.miniToolbarPosition = { x: payload.x, y: payload.y };
    if (toolbarPositionSaveTimer !== null) clearTimeout(toolbarPositionSaveTimer);
    toolbarPositionSaveTimer = setTimeout(() => {
      toolbarPositionSaveTimer = null;
      saveSettings();
      broadcastSettings();
    }, 180);
  });
  document.querySelector<HTMLElement>("#floating-resize-handle")?.addEventListener("pointerdown", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget as HTMLElement;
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
      handle.setPointerCapture(event.pointerId);
      const resize = (moveEvent: PointerEvent) => {
        void current.setSize(new LogicalSize(
          Math.max(566, start.width + moveEvent.clientX - start.x),
          Math.max(104, start.height + moveEvent.clientY - start.y),
        )).catch((error: unknown) => {
          console.error(`调整迷你悬浮条大小失败：${error instanceof Error ? error.message : String(error)}`);
        });
      };
      const stopResizing = (upEvent: PointerEvent) => {
        handle.removeEventListener("pointermove", resize);
        handle.removeEventListener("pointerup", stopResizing);
        handle.removeEventListener("pointercancel", stopResizing);
        if (handle.hasPointerCapture(upEvent.pointerId)) handle.releasePointerCapture(upEvent.pointerId);
      };
      handle.addEventListener("pointermove", resize);
      handle.addEventListener("pointerup", stopResizing);
      handle.addEventListener("pointercancel", stopResizing);
    } catch (error) {
      console.error(`开始调整迷你悬浮条大小失败：${error instanceof Error ? error.message : String(error)}`);
    }
  });
  void listen<Settings>("shade-settings", ({ payload }) => {
    Object.assign(settings, payload);
    applySettingsToRoot();
    renderMiniPresets();
    syncMiniWidthControl();
  });
} else {
  document.body.classList.add("main-window-mode");
  root.classList.add("main-window-mode");
  initializeNavigation();
  renderSettings();
  if (isTauri) {
    void listen<string>("shortcut-action", ({ payload }) => {
      if (settings.shortcutsEnabled) applyAction(payload);
    });
    void listen<string | null>("mask-selected", ({ payload }) => {
      selectedMask = payload;
      showStatus(payload ? `已选中${payload === "left" ? "左" : "右"}侧挡板，可用方向键微调` : "挡板未选中");
    });
    void listen<{ width: number; height: number }>("interaction-adjusted", ({ payload }) => {
      queueInteractionAdjusted(payload);
    });
    void listen<number>("width-control-adjusted", ({ payload }) => {
      if (!Number.isFinite(payload)) {
        console.error("收到无效的滑块挡板宽度");
        return;
      }
      setOverlaySettings({ width: Math.max(20, Math.min(800, Math.round(payload))) });
    });
    void listen<{ side: string; width: number }>("mask-width-dragged", ({ payload }) => {
      if ((payload.side !== "left" && payload.side !== "right") || !Number.isFinite(payload.width)) {
        console.error("收到无效的挡板宽度拖拽事件");
        return;
      }
      selectedMask = payload.side;
      setOverlaySettings({ width: Math.max(20, Math.min(800, Math.round(payload.width))) }, false);
    });
    void listen<{ side: string; width: number }>("mask-width-drag-finished", ({ payload }) => {
      if ((payload.side !== "left" && payload.side !== "right") || !Number.isFinite(payload.width)) {
        console.error("收到无效的挡板宽度拖拽完成事件");
        return;
      }
      selectedMask = payload.side;
      setOverlaySettings({ width: Math.max(20, Math.min(800, Math.round(payload.width))) });
    });
    void listen<{ index: number; width: number }>("width-preset-selected", ({ payload }) => {
      const preset = settings.presets[payload.index];
      setOverlaySettings({ width: payload.width });
      showRulerTemporarily();
      if (preset) recordPresetUse(payload.index);
      showStatus(`已应用宽度预设：${payload.width} px${preset ? `（${preset.name}）` : ""}`);
    });
    void listen<number>("target-window-picked", async ({ payload }) => {
      try {
        await invoke("select_target_window", { handle: payload });
        overlayVisible = true;
        syncOverlayControls();
        await loadTargetWindows();
      } catch (error) {
        showStatus(`设置目标窗口失败：${error instanceof Error ? error.message : String(error)}`);
      }
    });
    void listen<Settings>("shade-settings", ({ payload }) => {
      Object.assign(settings, payload);
      saveSettings();
      syncControls();
      renderWidthPresets();
    });
  }
  window.addEventListener("keydown", (event) => {
    if (!isTauri && event.key === "F12") {
      event.preventDefault();
      applyAction("toggle-mini-toolbar");
      return;
    }
    if (!isTauri && settings.shortcutsEnabled && event.ctrlKey && event.key.toLowerCase() === "n") {
      event.preventDefault();
      openPresetDialog();
      return;
    }
    if (
      !settings.shortcutsEnabled
      || event.target instanceof HTMLInputElement
      || event.target instanceof HTMLSelectElement
      || event.target instanceof HTMLTextAreaElement
    ) return;
    if (!isTauri && event.key === "Escape") applyAction("minimize-width");
    if (!isTauri && event.key === "F3") applyAction("toggle-overlay");
    if (event.key === "ArrowUp") applyAction("increase-height");
    if (event.key === "ArrowDown") applyAction("decrease-height");
    if (event.key === "ArrowLeft") applyAction("decrease-width");
    if (event.key === "ArrowRight") applyAction("increase-width");
    if (event.key === "-") applyAction("toggle-lock");
  });
}
