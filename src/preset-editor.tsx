import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GlassButton } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { createSettingsStore } from "@/shared/settings-store";
import { clampPresetWidth, MASK_WIDTH_MAX, type WidthPreset } from "@/shared/settings";
import { installDesktopShell } from "@/shared/desktop-shell";
import { invokeTauri, commands, isTauri } from "@/shared/tauri";
import "./app.css";

// Preset editor: no text selection on its chrome, no native context menu.
installDesktopShell();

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
      setName(presets.length < 30 ? `预设${presets.length + 1}` : "");
      setWidthText(String(store.settings.width));
      setDraftWidth(store.settings.width);
      setReady(true);
    });
  }, []);

  const syncNameFromTarget = (nextTarget: string) => {
    const presets = store.settings.presets;
    if (nextTarget === "new") {
      setName(`预设${presets.length + 1}`);
    } else {
      setName(presets[Number(nextTarget)]?.name ?? "");
    }
  };

  const closeWindow = async () => {
    if (isTauri) {
      try {
        await invokeTauri(commands.hidePresetEditor);
      } catch (error) {
        console.error("隐藏预设编辑器失败：", error);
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
  const options = presets.length < 30 ? [<option key="new" value="new">新增预设</option>] : [];
  presets.forEach((preset, index) => {
    options.push(
      <option key={index} value={String(index)}>覆盖：{preset.name || "未命名"}（{preset.width} px）</option>,
    );
  });

  return (
    <div className="editor-root">
      <div className="editor-card">
        <div className="editor-head">
          <h1 className="text-[17px] font-semibold">添加或覆盖宽度预设</h1>
          <p className="mt-1 text-[13px] opacity-70">保存一个常用挡板宽度，方便在控制台或悬浮条中快速调用。</p>
        </div>

        <div className="flex flex-col gap-4 py-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-neutral-300">操作</span>
            <select
              value={target}
              onChange={(e) => { setTarget(e.target.value); syncNameFromTarget(e.target.value); }}
              className="h-11 rounded-full bg-white/10 px-4 text-sm text-neutral-100 outline-none"
            >
              {options}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-neutral-300">名称</span>
            <GlassInput
              aria-label="预设名称"
              value={name}
              onValueChange={(next) => setName(String(next))}
              maxLength={24}
              placeholder="预设名称"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-neutral-300">宽度（px）</span>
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
              className="h-11 rounded-full bg-white/10 px-4 text-sm text-neutral-100 outline-none"
            />
          </label>
        </div>

        <div className="mt-2.5 flex gap-2.5">
          <GlassButton material="clear" className="flex-1 overflow-hidden" onClick={() => void closeWindow()}>取消</GlassButton>
          <GlassButton material="tinted" className="flex-1 overflow-hidden bg-[#7867ff] text-white" onClick={handleSubmit}>保存</GlassButton>
        </div>
      </div>
    </div>
  );
}

const container = document.getElementById("root");
if (!container) throw new Error("Root container #root not found");
createRoot(container).render(<PresetEditorApp />);
