import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createSettingsStore } from "@/shared/settings-store";
import { clampPresetWidth, MASK_WIDTH_MAX, type WidthPreset } from "@/shared/settings";
import { installDesktopShell } from "@/shared/desktop-shell";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invokeTauri, commands, isTauri } from "@/shared/tauri";
import "./app.css";
import { t } from "./shared/i18n";

// Preset editor: no text selection on its chrome, no native context menu.
installDesktopShell();
// Frameless window: the card is the window, so the page itself must stay transparent.
document.body.classList.add("preset-editor-mode");

const store = createSettingsStore();

function PresetEditorApp() {
  const [target, setTarget] = useState<string>("new");
  const [name, setName] = useState("");
  const [widthText, setWidthText] = useState<string>(String(store.settings.width));
  const [draftWidth, setDraftWidth] = useState<number>(store.settings.width);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void store.load().then(() => {
      const presets = store.settings.presets;
      setTarget(presets.length < 30 ? "new" : "0");
      setName(presets.length < 30 ? t("预设{seq}", { seq: presets.length + 1 }) : "");
      setWidthText(String(store.settings.width));
      setDraftWidth(store.settings.width);
      setReady(true);
    });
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
            <h1 className="text-[17px] font-semibold">{t("添加或覆盖宽度预设")}</h1>
            <p className="mt-1 text-[13px] opacity-70">{t("保存常用挡板宽度，便于在控制台或悬浮条中调用。")}</p>
          </div>
          <button
            type="button"
            aria-label={t("关闭")}
            title={t("关闭（Esc）")}
            onClick={() => void closeWindow()}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-[color:var(--line-1)] bg-[color:var(--fill-1)] text-[11px] leading-none text-[color:var(--tx-3)] transition-colors hover:border-[color:var(--line-3)] hover:bg-[color:var(--fill-3)] hover:text-[color:var(--tx-hi)]"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-4 py-2">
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

        <div className="mt-2.5 flex gap-2.5">
          <button
            type="button"
            onClick={() => void closeWindow()}
            className="h-10 flex-1 rounded-full border border-[color:var(--line-2)] bg-[color:var(--fill-1)] text-[13px] font-semibold text-[color:var(--accent)] transition-colors hover:border-[color:var(--line-3)] hover:bg-[color:var(--fill-3)] hover:text-[color:var(--tx-hi)]"
          >
            {t("取消")}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="h-10 flex-1 rounded-full bg-[#7867ff] text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(120,103,255,0.4)] transition-[filter] hover:brightness-110"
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
