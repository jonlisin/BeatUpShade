import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createSettingsStore } from "@/shared/settings-store";
import { clampPresetWidth, MASK_WIDTH_MAX, type WidthPreset } from "@/shared/settings";
import { installDesktopShell } from "@/shared/desktop-shell";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invokeTauri, commands, isTauri } from "@/shared/tauri";
import "./app.css";
import { t } from "./shared/i18n";

// Preset editor: no text selection on its chrome, no native context menu.
installDesktopShell();
// Frameless window: the card is the window, so the page itself must stay transparent.
document.body.classList.add("preset-editor-mode");

const store = createSettingsStore();

/** Window heights: the add / overwrite form, and the shorter in-place edit form. */
const FORM_HEIGHT = 470;
const EDIT_HEIGHT = 336;

/** Resize the window to `height`, keeping whatever width the user dragged it to. */
async function fitWindow(height: number): Promise<void> {
  try {
    const win = getCurrentWindow();
    const factor = await win.scaleFactor();
    const size = await win.innerSize();
    if (Math.abs(size.height / factor - height) <= 1) return;
    await win.setSize(new LogicalSize(size.width / factor, height));
  } catch (error) {
    console.error(t("调整预设编辑器高度失败："), error);
  }
}

function PresetEditorApp() {
  const [target, setTarget] = useState<string>("new");
  const [name, setName] = useState("");
  const [widthText, setWidthText] = useState<string>(String(store.settings.width));
  const [draftWidth, setDraftWidth] = useState<number>(store.settings.width);
  const [ready, setReady] = useState(false);
  // Editing one preset in place (double-clicked in the mini toolbar) instead of the
  // add / overwrite form: the picker is hidden and the two fields act on that preset.
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    void (async () => {
      await store.load();
      const presets = store.settings.presets;
      // The window is reloaded on every open, so the backend hands over which preset
      // to edit; anything else opens the add / overwrite form as before.
      let requested: number | null = null;
      if (isTauri) {
        try {
          requested = await invokeTauri<number | null>(commands.presetEditorTarget);
        } catch {
          requested = null;
        }
      }
      const preset = requested === null ? undefined : presets[requested];
      if (preset && requested !== null) {
        setEditing(true);
        setTarget(String(requested));
        setName(preset.name);
        setWidthText(String(preset.width));
        setDraftWidth(preset.width);
      } else {
        setEditing(false);
        setTarget(presets.length < 30 ? "new" : "0");
        setName(presets.length < 30 ? t("预设{seq}", { seq: presets.length + 1 }) : "");
        setWidthText(String(store.settings.width));
        setDraftWidth(store.settings.width);
      }
      setReady(true);
      // The edit form drops the preset picker, so it fits a shorter card: the window
      // is sized to the form instead of leaving a band of empty glass under it.
      if (isTauri) {
        void fitWindow(preset ? EDIT_HEIGHT : FORM_HEIGHT);
      }
    })();
  }, []);

  const syncNameFromTarget = (nextTarget: string) => {
    const presets = store.settings.presets;
    if (nextTarget === "new") {
      setName(t("预设{seq}", { seq: presets.length + 1 }));
    } else {
      setName(presets[Number(nextTarget)]?.name ?? "");
    }
  };

  // ESC leaves the form the way 取消 does (frameless windows have no system close button).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      void closeWindow();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Drag the window by its head — a frameless window has no title bar to grab.
  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !isTauri) return;
    if (event.target instanceof Element && event.target.closest("button")) return;
    void getCurrentWindow().startDragging();
  };

  const closeWindow = async () => {
    if (isTauri) {
      try {
        await invokeTauri(commands.hidePresetEditor);
      } catch (error) {
        console.error(t("隐藏预设编辑器失败："), error);
      }
    }
  };

  const handleSubmit = () => {
    const trimmed = name.trim().slice(0, 24);
    const roundedWidth = clampPresetWidth(draftWidth);
    if (!trimmed || !Number.isFinite(roundedWidth)) return;

    const presets = store.settings.presets.map((preset) => ({ ...preset }));
    if (target === "new") {
      if (presets.length >= 30) return;
      presets.push({ name: trimmed, width: roundedWidth, usageCount: 0, positionLocked: false });
    } else {
      const existing = presets[Number(target)];
      if (!existing) return;
      presets[Number(target)] = { ...existing, name: trimmed, width: roundedWidth };
    }
    store.settings.presets = presets;
    store.save();
    store.broadcast();
    void closeWindow();
  };

  if (!ready) return <div className="editor-root" />;

  const presets: WidthPreset[] = store.settings.presets;
  const options = presets.length < 30 ? [<option key="new" value="new">{t("新增预设")}</option>] : [];
  presets.forEach((preset, index) => {
    options.push(
      <option key={index} value={String(index)}>{t("覆盖：{name}（{width} px）", { name: t(preset.name || "未命名"), width: preset.width })}</option>,
    );
  });

  return (
    <div className="editor-root">
      <div className="editor-card">
        <div className="editor-head" onPointerDown={startDrag}>
          <div className="min-w-0">
            <h1 className="text-[18px] font-semibold">{editing ? t("编辑预设") : t("添加或覆盖宽度预设")}</h1>
            <p className="mt-1 text-[14px] opacity-70">
              {editing ? t("修改这个预设的名称与宽度，保存后立即生效。") : t("保存常用挡板宽度，便于在控制台或悬浮条中调用。")}
            </p>
          </div>
          <button
            type="button"
            aria-label={t("关闭")}
            title={t("关闭（Esc）")}
            onClick={() => void closeWindow()}
            className="hit-glass grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] leading-none text-[color:var(--tx-3)] hover:text-[color:var(--tx-hi)]"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-4 py-2">
          {!editing && (
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-[color:var(--tx-2)]">{t("操作")}</span>
            <select
              value={target}
              onChange={(e) => { setTarget(e.target.value); syncNameFromTarget(e.target.value); }}
              className="h-11 rounded-full bg-[color:var(--fill-2)] px-4 text-sm text-[color:var(--tx-1)] outline-none"
            >
              {options}
            </select>
          </label>
          )}
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-[color:var(--tx-2)]">{t("名称")}</span>
            <input
              aria-label={t("预设名称")}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              placeholder={t("预设名称")}
              className="h-11 rounded-full bg-[color:var(--fill-2)] px-4 text-sm text-[color:var(--tx-1)] outline-none placeholder:text-[color:var(--tx-3)] focus:bg-[color:var(--fill-3)]"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-[color:var(--tx-2)]">{t("宽度（px）")}</span>
            <input
              type="number"
              min={20}
              max={MASK_WIDTH_MAX}
              step={1}
              value={widthText}
              onChange={(e) => {
                setWidthText(e.target.value);
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed)) setDraftWidth(parsed);
              }}
              onBlur={() => setWidthText(String(draftWidth))}
              className="h-11 rounded-full bg-[color:var(--fill-2)] px-4 text-sm text-[color:var(--tx-1)] outline-none"
            />
          </label>
        </div>

        <div className="mt-auto flex gap-2.5 pt-2.5">
          <button
            type="button"
            onClick={() => void closeWindow()}
            className="hit-glass h-10 flex-1 rounded-full text-[14px] font-semibold text-[color:var(--accent)] hover:text-[color:var(--tx-hi)]"
          >
            {t("取消")}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="hit-sheen h-10 flex-1 rounded-full bg-[#7867ff] text-[14px] font-semibold text-white shadow-[0_4px_14px_rgba(120,103,255,0.4)] hover:brightness-110"
          >
            {t("保存")}
          </button>
        </div>
      </div>
    </div>
  );
}

const container = document.getElementById("root");
if (!container) throw new Error("Root container #root not found");
createRoot(container).render(<PresetEditorApp />);
