import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

type Settings = {
  height: number;
  width: number;
  position: number;
  color: string;
  image: string | null;
  ruler: boolean;
  locked: boolean;
  shortcutsEnabled: boolean;
};

type TargetWindow = {
  handle: number;
  title: string;
  processName: string;
  isDefault: boolean;
  selected: boolean;
};

const defaults: Settings = {
  height: 220,
  width: 150,
  position: 50,
  color: "#e7a74f",
  image: null,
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

function readSettings(): Settings {
  const saved = localStorage.getItem("screen-shade-settings");
  if (!saved) return { ...defaults };
  try {
    const parsed = JSON.parse(saved) as Partial<Settings>;
    return {
      ...defaults,
      ...parsed,
      height: Math.max(40, Math.min(1000, Number(parsed.height) || defaults.height)),
      width: Math.max(20, Math.min(800, Number(parsed.width) || defaults.width)),
      position: Math.max(5, Math.min(95, Number(parsed.position) || defaults.position)),
      color: typeof parsed.color === "string" && /^#[\da-f]{6}$/i.test(parsed.color)
        ? parsed.color
        : defaults.color,
      image: typeof parsed.image === "string" && parsed.image.startsWith("data:image/")
        ? parsed.image
        : null,
    };
  } catch {
    return { ...defaults };
  }
}

function saveSettings(): void {
  try {
    localStorage.setItem("screen-shade-settings", JSON.stringify(settings));
  } catch (error) {
    showStatus(`设置保存失败：${error instanceof Error ? error.message : String(error)}`);
  }
  root.style.setProperty("--mask-height", `${settings.height}px`);
  root.style.setProperty("--mask-width", `${settings.width}px`);
  root.style.setProperty("--mask-position", `${settings.position}%`);
  root.style.setProperty("--mask-color", settings.color);
  if (settings.image) {
    root.style.setProperty("--mask-image", `url("${settings.image}")`);
  } else {
    root.style.removeProperty("--mask-image");
  }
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
  const positionValue = document.querySelector<HTMLElement>("#position-value");

  if (width) {
    width.value = String(settings.width);
    if (widthValue) widthValue.textContent = `${settings.width} px`;
    width.addEventListener("input", () => {
      setOverlaySettings({ width: Number(width.value) });
      if (widthValue) widthValue.textContent = `${width.value} px`;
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
    Object.assign(settings, defaults);
    saveSettings();
    syncControls();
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
