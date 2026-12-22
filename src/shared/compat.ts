// Backend contract for the compatibility self-check (`run_compat_check`).

export type CompatLevel = "ok" | "warn" | "error";

export type CompatCheck = {
  id: string;
  /** Stable key such as `"dpi.mismatch"`; the UI localises from it. */
  variant?: string;
  level: CompatLevel;
  title: string;
  detail: string;
  /** Values interpolated into the localised copy (`{width}`, `{scale}`, …). */
  params?: Record<string, string>;
};

export type CompatReport = {
  level: CompatLevel;
  checks: CompatCheck[];
};

/** Chinese source strings; run them through `t()` before rendering. */
export const COMPAT_LEVEL_LABELS: Record<CompatLevel, string> = {
  ok: "一切正常",
  warn: "需要留意",
  error: "存在问题",
};
