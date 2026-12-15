import { invoke } from "@tauri-apps/api/core";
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
  ruler: boolean;
  locked: boolean;
  shortcutsEnabled: boolean;
};

type WidthPreset = {
  name: string;
  width: number;
};

type TargetWindow = {
  handle: number;
  title: string;
  processName: string;
  isDefault: boolean;
  selected: boolean;
};

const defaults: Settings = {
  height: 200,
  width: 200,
  opacity: 100,
  position: 69,
  color: "#08090b",
  image: null,
  presets: Array.from({ length: 10 }, (_, index) => ({
    name: `预设${index + 1}`,
    width: (index + 1) * 50,
  })),
  ruler: true,
  locked: false,
  shortcutsEnabled: true,
};

const isTauri = "__TAURI_INTERNALS__" in window;
const isOverlayWindow = isTauri && getCurrentWindow().label === "overlay";
const root = document.documentElement;
const settings = readSettings();
const status = document.querySelector<HTMLElement>("#status");
let overlayVisible = false;
let targetWindowsInitialized = false;
let presetsExpanded = false;

function readSettings(): Settings {
  const saved = localStorage.getItem("screen-shade-settings");
  if (!saved) return { ...defaults, presets: defaults.presets.map((preset) => ({ ...preset })) };
  try {
    const parsed = JSON.parse(saved) as Partial<Settings>;
    return {
      ...defaults,
      ...parsed,
      height: Math.max(40, Math.min(1000, Number(parsed.height) || defaults.height)),
      width: Math.max(20, Math.min(800, Number(parsed.width) || defaults.width)),
      opacity: Math.max(20, Math.min(100, Number(parsed.opacity) || defaults.opacity)),
      position: Math.max(5, Math.min(95, Number(parsed.position) || defaults.position)),
      presets: normalizePresets(parsed.presets),
      color: typeof parsed.color === "string" && /^#[\da-f]{6}$/i.test(parsed.color)
        ? parsed.color
        : defaults.color,
      image: typeof parsed.image === "string" && parsed.image.startsWith("data:image/")
        ? parsed.image
        : null,
    };
  } catch {
    return { ...defaults, presets: defaults.presets.map((preset) => ({ ...preset })) };
  }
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
    }];
  });
}

function saveSettings(): void {
  try {
    localStorage.setItem("screen-shade-settings", JSON.stringify(settings));
  } catch (error) {
    showStatus(`设置保存失败：${error instanceof Error ? error.message : String(error)}`);
  }
  root.style.setProperty("--mask-height", `${settings.height}px`);
  root.style.setProperty("--mask-width", `${settings.width}px`);
  root.style.setProperty("--mask-opacity-percent", `${settings.opacity}%`);
  root.style.setProperty("--mask-position", `${settings.position}%`);
  root.style.setProperty("--mask-color", settings.color);
  if (settings.image) {
    root.style.setProperty("--mask-image", `url("${settings.image}")`);
  } else {
    root.style.removeProperty("--mask-image");
  }
  root.classList.toggle("mask-has-image", Boolean(settings.image));
  root.classList.toggle("ruler-hidden", !settings.ruler);
  root.classList.toggle("shade-locked", settings.locked);
}

function showStatus(message: string): void {
  if (status) status.textContent = message;
}

async function setOverlayVisible(visible: boolean): Promise<void> {
  try {
    if (isTauri) {
      await invoke("set_overlay_visible", { visible });
    } else {
      document.querySelector("#preview-overlay")?.classList.toggle("is-visible", visible);
    }
    overlayVisible = visible;
    showStatus(visible ? "挡板已显示" : "挡板已隐藏");
  } catch (error) {
    showStatus(`挡板操作失败：${error instanceof Error ? error.message : String(error)}`);
  }
}

function setOverlaySettings(next: Partial<Settings>): void {
  Object.assign(settings, next);
  saveSettings();
  syncControls();
  if (isTauri) {
    void emit("shade-settings", settings).catch((error: unknown) => {
      showStatus(`同步设置失败：${error instanceof Error ? error.message : String(error)}`);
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
    selector.replaceChildren(new Option("选择目标窗口…", ""));
    for (const item of windows) {
      const option = new Option(
        `${item.isDefault ? "★ " : ""}${item.title} — ${item.processName || "未知进程"}`,
        String(item.handle),
      );
      option.selected = item.selected;
      selector.add(option);
    }
    if (selected) {
      showStatus(`正在跟随：${selected.title}`);
    } else if (windows.length === 0) {
      showStatus("未发现可用窗口；启动目标程序后刷新列表");
    }
  } catch (error) {
    showStatus(`读取窗口列表失败：${error instanceof Error ? error.message : String(error)}`);
  }
}

async function captureScreen(): Promise<void> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    showStatus("当前环境不支持屏幕捕获");
    return;
  }

  let stream: MediaStream | undefined;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
    const video = document.createElement("video");
    video.srcObject = stream;
    await new Promise<void>((resolve) => {
      video.addEventListener("loadedmetadata", () => resolve(), { once: true });
    });
    await video.play();
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("无法初始化截图画布");
    context.drawImage(video, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error("无法生成截图"));
      }, "image/png");
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `screen-shade-${new Date().toISOString().replace(/:/g, "-")}.png`;
    link.click();
    URL.revokeObjectURL(url);
    showStatus("截图已保存到下载目录");
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      showStatus("已取消屏幕捕获");
      return;
    }
    showStatus(`截图失败：${error instanceof Error ? error.message : String(error)}`);
  } finally {
    stream?.getTracks().forEach((track) => track.stop());
  }
}

function applyAction(action: string): void {
  switch (action) {
    case "toggle-overlay":
      void setOverlayVisible(!overlayVisible);
      break;
    case "hide-overlay":
      void setOverlayVisible(false);
      break;
    case "toggle-ruler":
      setOverlaySettings({ ruler: !settings.ruler });
      break;
    case "increase-height":
      setOverlaySettings({ height: Math.min(1000, settings.height + 10) });
      break;
    case "decrease-height":
      setOverlaySettings({ height: Math.max(40, settings.height - 10) });
      break;
    case "toggle-lock":
      setOverlaySettings({ locked: !settings.locked });
      break;
  }
}

function renderSettings(): void {
  const width = document.querySelector<HTMLInputElement>("#width");
  const height = document.querySelector<HTMLInputElement>("#height");
  const position = document.querySelector<HTMLInputElement>("#position");
  const color = document.querySelector<HTMLInputElement>("#band-color");
  const image = document.querySelector<HTMLInputElement>("#mask-image");
  const ruler = document.querySelector<HTMLInputElement>("#ruler-enabled");
  const locked = document.querySelector<HTMLInputElement>("#lock-enabled");
  const shortcuts = document.querySelector<HTMLInputElement>("#shortcuts-enabled");
  const heightValue = document.querySelector<HTMLElement>("#height-value");
  const widthValue = document.querySelector<HTMLElement>("#width-value");
  const opacity = document.querySelector<HTMLInputElement>("#opacity");
  const opacityValue = document.querySelector<HTMLElement>("#opacity-value");
  const positionValue = document.querySelector<HTMLElement>("#position-value");

  if (width) {
    width.value = String(settings.width);
    if (widthValue) widthValue.textContent = `${settings.width} px`;
    width.addEventListener("input", () => {
      setOverlaySettings({ width: Number(width.value) });
      if (widthValue) widthValue.textContent = `${width.value} px`;
    });
  }
  if (opacity) {
    opacity.value = String(settings.opacity);
    if (opacityValue) opacityValue.textContent = `${settings.opacity}%`;
    opacity.addEventListener("input", () => {
      setOverlaySettings({ opacity: Number(opacity.value) });
      if (opacityValue) opacityValue.textContent = `${opacity.value}%`;
    });
  }
  if (height) {
    height.value = String(settings.height);
    if (heightValue) heightValue.textContent = `${settings.height} px`;
    height.addEventListener("input", () => {
      setOverlaySettings({ height: Number(height.value) });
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
  if (ruler) {
    ruler.checked = settings.ruler;
    ruler.addEventListener("change", () => setOverlaySettings({ ruler: ruler.checked }));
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
  renderWidthPresets();

  document.querySelector("#show-shade")?.addEventListener("click", () => void setOverlayVisible(true));
  document.querySelector("#hide-shade")?.addEventListener("click", () => void setOverlayVisible(false));
  document.querySelector("#capture-screen")?.addEventListener("click", () => void captureScreen());
  document.querySelector("#refresh-windows")?.addEventListener("click", () => void loadTargetWindows());
  document.querySelector<HTMLSelectElement>("#target-window")?.addEventListener("change", async (event) => {
    const value = (event.currentTarget as HTMLSelectElement).value;
    try {
      await invoke("select_target_window", { handle: value ? Number(value) : null });
      overlayVisible = Boolean(value);
      await loadTargetWindows();
      if (!value) {
        overlayVisible = false;
        showStatus("已取消目标窗口");
      }
    } catch (error) {
      showStatus(`设置目标窗口失败：${error instanceof Error ? error.message : String(error)}`);
      await loadTargetWindows();
    }
  });
  document.querySelector("#reset-settings")?.addEventListener("click", () => {
    Object.assign(settings, defaults, {
      presets: defaults.presets.map((preset) => ({ ...preset })),
    });
    saveSettings();
    syncControls();
    presetsExpanded = false;
    renderWidthPresets();
    if (isTauri) {
      void emit("shade-settings", settings).catch((error: unknown) => {
        showStatus(`同步设置失败：${error instanceof Error ? error.message : String(error)}`);
      });
    }
    if (image) image.value = "";
    showStatus("设置已恢复默认值");
  });
  void loadTargetWindows();
}

function syncControls(): void {
  const width = document.querySelector<HTMLInputElement>("#width");
  const widthValue = document.querySelector<HTMLElement>("#width-value");
  const opacity = document.querySelector<HTMLInputElement>("#opacity");
  const opacityValue = document.querySelector<HTMLElement>("#opacity-value");
  const height = document.querySelector<HTMLInputElement>("#height");
  const heightValue = document.querySelector<HTMLElement>("#height-value");
  const position = document.querySelector<HTMLInputElement>("#position");
  const positionValue = document.querySelector<HTMLElement>("#position-value");
  const color = document.querySelector<HTMLInputElement>("#band-color");
  const ruler = document.querySelector<HTMLInputElement>("#ruler-enabled");
  const locked = document.querySelector<HTMLInputElement>("#lock-enabled");
  const shortcuts = document.querySelector<HTMLInputElement>("#shortcuts-enabled");
  if (width) width.value = String(settings.width);
  if (widthValue) widthValue.textContent = `${settings.width} px`;
  if (opacity) opacity.value = String(settings.opacity);
  if (opacityValue) opacityValue.textContent = `${settings.opacity}%`;
  if (height) height.value = String(settings.height);
  if (heightValue) heightValue.textContent = `${settings.height} px`;
  if (position) {
    position.value = String(settings.position);
    position.disabled = settings.locked;
  }
  if (positionValue) positionValue.textContent = `${settings.position}%`;
  if (color) color.value = settings.color;
  if (ruler) ruler.checked = settings.ruler;
  if (locked) locked.checked = settings.locked;
  if (shortcuts) shortcuts.checked = settings.shortcutsEnabled;
}

function renderWidthPresets(): void {
  const buttons = document.querySelector<HTMLElement>("#width-presets");
  const editor = document.querySelector<HTMLElement>("#preset-editor");
  const expand = document.querySelector<HTMLButtonElement>("#expand-presets");
  const add = document.querySelector<HTMLButtonElement>("#add-preset");
  if (!buttons || !editor || !expand || !add) return;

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

  expand.hidden = settings.presets.length <= 10;
  expand.textContent = presetsExpanded ? "收起" : `展开（${settings.presets.length}）`;
  add.disabled = settings.presets.length >= 30;
}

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
  if (settings.presets.length >= 30) return;
  settings.presets.push({
    name: `预设${settings.presets.length + 1}`,
    width: settings.width,
  });
  presetsExpanded = settings.presets.length > 10;
  saveSettings();
  renderWidthPresets();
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
  renderWidthPresets();
});

saveSettings();

if (isOverlayWindow) {
  document.body.classList.add("overlay-mode");
  root.classList.add("overlay-mode");
  void listen<Settings>("shade-settings", ({ payload }) => {
    Object.assign(settings, payload);
    saveSettings();
  });
} else {
  renderSettings();
  if (isTauri) {
    void listen<string>("shortcut-action", ({ payload }) => {
      if (settings.shortcutsEnabled) applyAction(payload);
    });
    void listen<Settings>("shade-settings", ({ payload }) => {
      Object.assign(settings, payload);
      saveSettings();
      syncControls();
    });
  }
  window.addEventListener("keydown", (event) => {
    if (
      !settings.shortcutsEnabled
      || event.target instanceof HTMLInputElement
      || event.target instanceof HTMLSelectElement
      || event.target instanceof HTMLTextAreaElement
    ) return;
    if (!isTauri && event.key === "F3") applyAction("toggle-overlay");
    if (!isTauri && event.key === "F10") applyAction("toggle-ruler");
    if (event.key === "Escape") applyAction("hide-overlay");
    if (event.key === "ArrowUp") applyAction("increase-height");
    if (event.key === "ArrowDown") applyAction("decrease-height");
    if (event.key === "-") applyAction("toggle-lock");
  });
}
