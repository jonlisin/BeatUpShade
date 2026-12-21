import { useEffect, useState } from "react";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogDescription,
  GlassDialogFooter,
} from "@/components/liquid-glass/glass-dialog";
import { GlassButton } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { defaults, MASK_WIDTH_MAX, type WidthPreset } from "@/shared/settings";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  presets: WidthPreset[];
  currentWidth: number;
  onSubmit: (name: string, width: number, index: number | "new") => void;
};

export function PresetDialog({ open, onOpenChange, presets, currentWidth, onSubmit }: Props) {
  const [target, setTarget] = useState<string>("new");
  const [name, setName] = useState("");
  const [widthText, setWidthText] = useState<string>(String(currentWidth));
  const [draftWidth, setDraftWidth] = useState<number>(currentWidth);

  useEffect(() => {
    if (open) {
      setTarget(presets.length < 30 ? "new" : "0");
      setName(presets.length < 30 ? `预设${presets.length + 1}` : "");
      setWidthText(String(currentWidth));
      setDraftWidth(currentWidth);
    }
  }, [open, presets.length, currentWidth]);

  const updateName = () => {
    if (target === "new") {
      setName(`预设${presets.length + 1}`);
    } else {
      setName(presets[Number(target)]?.name ?? "");
    }
  };

  const handleSubmit = () => {
    const trimmed = name.trim().slice(0, 24);
    if (!trimmed || !Number.isFinite(draftWidth)) return;
    onSubmit(trimmed, draftWidth, target === "new" ? "new" : Number(target));
    onOpenChange(false);
  };

  const options = presets.length < 30 ? [<option key="new" value="new">新增预设</option>] : [];
  presets.forEach((preset, index) => {
    options.push(
      <option key={index} value={String(index)}>覆盖：{preset.name || "未命名"}（{preset.width} px）</option>,
    );
  });

  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent>
        <GlassDialogTitle>添加或覆盖宽度预设</GlassDialogTitle>
        <GlassDialogDescription>保存一个常用挡板宽度，方便在控制台或悬浮条中快速调用。</GlassDialogDescription>

        <div className="flex flex-col gap-4 py-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-neutral-300">操作</span>
            <select
              value={target}
              onChange={(e) => { setTarget(e.target.value); updateName(); }}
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

        <GlassDialogFooter>
          {/* pull={false}: inside the dialog a held pointer's stretch has nowhere to go
              and was left behind as a warped blob when the dialog closed under it. */}
          <GlassButton material="clear" pull={false} className="overflow-hidden" onClick={() => onOpenChange(false)}>取消</GlassButton>
          <GlassButton material="tinted" pull={false} className="overflow-hidden bg-[#7867ff] text-white" onClick={handleSubmit}>保存</GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}

export { defaults };
