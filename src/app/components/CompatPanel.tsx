import { useState } from "react";

import { GlassButton } from "@/components/liquid-glass";
import { COMPAT_LEVEL_LABELS, type CompatLevel, type CompatReport } from "@/shared/compat";
import { compatDetail, compatTitle } from "@/shared/compat-copy";
import { t } from "../../shared/i18n";

/** Colour tokens come from CSS so the light theme can deepen them. */
const levelColor = (level: CompatLevel) => `var(--compat-${level})`;
const levelFill = (level: CompatLevel) => `var(--compat-${level}-bg)`;

type CompatPanelProps = {
  report: CompatReport | null;
  running: boolean;
  onRun: () => void;
};

/**
 * The compatibility self-check: elevation, exclusive fullscreen and DPI
 * mismatch are the three things that silently break an overlay on Windows, so
 * they get a permanent, re-runnable spot in the console page.
 */
export function CompatPanel({ report, running, onRun }: CompatPanelProps) {
  const level = report?.level ?? "ok";
  const [open, setOpen] = useState(false);
  const issues = report ? report.checks.filter((item) => item.level !== "ok") : [];
  const issueCount = issues.length;
  const firstIssue = issues[0] ? compatTitle(issues[0]) : "";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-1.5">
          <span className="shell-eyebrow shrink-0 whitespace-nowrap font-bold uppercase tracking-[0.13em] text-[color:var(--accent)]">
            {t("兼容性")}
          </span>
          {report && (
            <span
              className="inline-flex h-[14px] shrink-0 items-center whitespace-nowrap rounded-full px-1.5 text-[10px] font-semibold leading-none"
              style={{ color: levelColor(level), background: levelFill(level) }}
            >
              {t(COMPAT_LEVEL_LABELS[level])}
            </span>
          )}
        </div>
        <GlassButton size="sm" className="h-6 shrink-0 px-2 text-[11px] btn-label-sm" onClick={onRun} disabled={running}>
          {running ? t("检测中…") : t("重新检测")}
        </GlassButton>
      </div>

      {!report && <p className="shell-hint">{t("正在检测运行环境…")}</p>}

      {report && (
        <div className="flex items-start justify-between gap-1.5">
          <p className="min-w-0 flex-1 text-[11px] leading-tight text-[color:var(--tx-2)]">
            {issueCount > 0 ? t("{n} 项待处理：{issue}", { n: issueCount, issue: firstIssue }) : t("检查完成")}
          </p>
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            className="hit-glass shrink-0 whitespace-nowrap rounded-full px-1.5 py-[2px] text-[10px] leading-none text-[color:var(--tx-2)] hover:text-[color:var(--tx-hi)]"
          >
            {open ? t("收起明细") : t("明细")}
          </button>
        </div>
      )}

      {report && open && (
        <div className="compat-detail flex flex-col gap-1">
          {report.checks.map((item) => (
            <div key={item.id} className="flex gap-1.5">
              <span
                aria-hidden="true"
                className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: levelColor(item.level) }}
              />
              <div className="min-w-0">
                <p className="text-[11px] leading-tight text-[color:var(--tx-1)]">{compatTitle(item)}</p>
                {item.level !== "ok" && (
                  <p className="text-[10px] leading-snug text-[color:var(--tx-3)]">{compatDetail(item)}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
