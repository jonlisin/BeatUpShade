import { useEffect, useState } from "react";
import { PlainDialog, PlainPanel, PlainPill } from "./plain-surface";
import { defaults, MASK_WIDTH_MAX, type WidthPreset } from "@/shared/settings";
import { t } from "../../shared/i18n";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  presets: WidthPreset[];
  currentWidth: number;
  onSubmit: (name: string, width: number, index: number | "new") => void;
};

const FIELD = "h-11 rounded-full bg-[color:var(--fill-1)] px-4 text-sm text-[color:var(--tx-hi)] outline-none ring-1 ring-white/10 ring-inset focus:ring-[#7867ff]/60";

/**
 * Add or overwrite a width preset. Uses the plain overlay surfaces (see
 * ./plain-surface) for the same reason the guide does: the WebGL glass cannot be
 * trusted inside a fixed overlay.
 */
export function PresetDialog({ open, onOpenChange, presets, currentWidth, onSubmit }: Props) {
  const [target, setTarget] = useState<string>("new");
  const [name, setName] = useState("");
  const [widthText, setWidthText] = useState<string>(String(currentWidth));
  const [draftWidth, setDraftWidth] = useState<number>(currentWidth);

  useEffect(() => {
    if (open) {
      setTarget(presets.length < 30 ? "new" : "0");
      setName(presets.length < 30 ? t("预设{seq}", { seq: presets.length + 1 }) : "");
      setWidthText(String(currentWidth));
      setDraftWidth(currentWidth);
    }
  }, [open, presets.length, currentWidth]);

  const updateName = () => {
    if (target === "new") {
      setName(t("预设{seq}", { seq: presets.length + 1 }));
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

  const options = presets.length < 30 ? [<option key="new" value="new">{t("新增预设")}</option>] : [];
  presets.forEach((preset, index) => {
    options.push(
      <option key={index} value={String(index)}>{t("覆盖：{name}（{width} px）", { name: preset.name || t("未命名"), width: preset.width })}</option>,
    );
  });

  return (
    <PlainDialog open={open} onClose={() => onOpenChange(false)}>
      <PlainPanel className="flex flex-col gap-1 p-4">
        <h2 className="text-[15px] font-bold text-[color:var(--tx-hi)]">{t("添加或覆盖宽度预设")}</h2>
        <p className="text-[11px] leading-relaxed text-[color:var(--tx-2)]">
          {t("保存常用挡板宽度，便于在控制台或悬浮条中调用。")}
        </p>

        <div className="flex flex-col gap-3 py-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] text-[color:var(--tx-2)]">{t("操作")}</span>
            <select
              aria-label={t("操作")}
              value={target}
              onChange={(e) => { setTarget(e.target.value); updateName(); }}
              className={FIELD}
            >
              {options}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] text-[color:var(--tx-2)]">{t("名称")}</span>
            <input
              type="text"
              aria-label={t("预设名称")}
              value={name}
              maxLength={24}
              placeholder={t("预设名称")}
              onChange={(e) => setName(e.target.value)}
              className={FIELD}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] text-[color:var(--tx-2)]">{t("宽度（px）")}</span>
            <input
              type="number"
              aria-label={t("预设宽度")}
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
              className={FIELD}
            />
          </label>
        </div>

        <div className="mt-1 flex items-center justify-end gap-2 border-t border-[color:var(--line-1)] pt-2.5">
          <PlainPill onClick={() => onOpenChange(false)}>{t("取消")}</PlainPill>
          <PlainPill variant="primary" onClick={handleSubmit}>{t("保存")}</PlainPill>
        </div>
      </PlainPanel>
    </PlainDialog>
  );
}

export { defaults };
