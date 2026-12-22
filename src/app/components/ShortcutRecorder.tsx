import { useEffect, useState } from "react";
import { bindingFromEvent, captureState } from "@/shared/keys";
import { t } from "../../shared/i18n";

type ShortcutRecorderProps = {
  label: string;
  binding: string;
  /** Short inline badge: t("全局")（游戏内也可用）or t("前台")（仅主窗口聚焦时生效）. */
  scope?: string;
  disabled?: boolean;
  /** Return false when the captured accelerator has to be rejected. */
  onCapture: (binding: string) => boolean;
};

/**
 * One keycap that turns into "press a key" mode on click. Only real keystrokes
 * are captured, so the binding always matches what the global shortcut parser
 * receives later.
 */
export function ShortcutRecorder({ label, binding, scope, disabled, onCapture }: ShortcutRecorderProps) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    captureState.active = listening;
    return () => {
      captureState.active = false;
    };
  }, [listening]);

  useEffect(() => {
    if (!listening) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const captured = bindingFromEvent(event);
      if (!captured) {
        setError(t("方向键与 Tab 已用于挡板微调，请更换其他按键"));
        return;
      }
      if (onCapture(captured)) {
        setListening(false);
        setError(null);
      } else {
        setError(t("「{key}」已被其他动作占用", { key: captured }));
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [listening, onCapture]);

  return (
    <div className="flex flex-col gap-0.5 border-b border-[color:var(--line-1)] py-1.5">
      <div className="flex min-h-6 items-center justify-between gap-1.5">
        <span className="min-w-0 flex-1 truncate text-[11px] text-[color:var(--tx-1)]">{label}</span>
        {scope && (
          <span
            title={scope === t("全局") ? t("全局有效，游戏内同样可用") : t("仅当主窗口处于前台时有效")}
            className="shrink-0 rounded border border-[color:var(--line-1)] px-1 py-[1px] text-[8px] leading-none text-[color:var(--tx-3)]"
          >
            {scope}
          </span>
        )}
        {listening && (
          <button
            type="button"
            onClick={() => {
              setListening(false);
              setError(null);
            }}
            title={t("取消录制，保留原来的组合键")}
            className="shrink-0 rounded-md border border-[color:var(--line-1)] px-1.5 py-0.5 text-[9px] text-[color:var(--tx-3)] transition-colors hover:border-[color:var(--line-3)] hover:text-[color:var(--tx-hi)]"
          >
            {t("取消")}
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setListening((current) => !current);
            setError(null);
          }}
          title={listening ? t("按下要使用的组合键（Esc 亦可绑定），点击「取消」放弃") : t("点击后按下新的组合键")}
          className={[
            "shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors",
            listening
              ? "border-[#7867ff] bg-[#7867ff]/25 text-[color:var(--tx-hi)]"
              : "border-[color:var(--line-2)] bg-[color:var(--fill-2)] text-[color:var(--accent-soft)] hover:border-[color:var(--line-3)] hover:text-[color:var(--tx-hi)]",
            disabled ? "cursor-not-allowed opacity-40" : "",
          ].join(" ")}
        >
          {listening ? t("请按下新的组合键…") : binding}
        </button>
      </div>
      {error && <span className="text-[9px] leading-tight text-[color:var(--danger)]">{error}</span>}
    </div>
  );
}
