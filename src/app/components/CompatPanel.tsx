import { useState } from "react";

import { GlassButton } from "@/components/liquid-glass";
import { COMPAT_LEVEL_LABELS, type CompatLevel, type CompatReport } from "@/shared/compat";

const LEVEL_COLORS: Record<CompatLevel, string> = {
  ok: "#79d4a9",
  warn: "#f0c36b",
  error: "#ff8b8b",
};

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
  const firstIssue = issues[0]?.title ?? "";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="shell-eyebrow font-bold uppercase tracking-[0.13em] text-[#a89dff]">兼容性</span>
          {report && (
            <span
              className="rounded-full px-1.5 py-[1px] text-[9px] font-semibold"
              style={{ color: LEVEL_COLORS[level], background: `${LEVEL_COLORS[level]}1f` }}
            >
              {COMPAT_LEVEL_LABELS[level]}
            </span>
          )}
          {report && (
            <button
              type="button"
              onClick={() => setOpen((current) => !current)}
              className="shrink-0 text-[9px] text-[#8b93ad] transition-colors hover:text-white"
            >
              {open ? "收起明细" : "明细"}
            </button>
          )}
        </div>
        <GlassButton size="sm" className="h-6 px-2 text-[10px]" onClick={onRun} disabled={running}>
          {running ? "检测中…" : "重新检测"}
        </GlassButton>
      </div>

      {!report && <p className="shell-hint">正在检测运行环境…</p>}

      {report && issueCount > 0 && (
        <p className="text-[10px] leading-tight text-[#b3bacd]">
          {issueCount} 项待处理：{firstIssue}
        </p>
      )}


      {report && open && (
        <div className="compat-detail flex flex-col gap-1">
          {report.checks.map((item) => (
            <div key={item.id} className="flex gap-1.5">
              <span
                aria-hidden="true"
                className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: LEVEL_COLORS[item.level] }}
              />
              <div className="min-w-0">
                <p className="text-[10px] leading-tight text-[#d5daea]">{item.title}</p>
                {item.level !== "ok" && (
                  <p className="text-[9px] leading-snug text-[#8b93ad]">{item.detail}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
