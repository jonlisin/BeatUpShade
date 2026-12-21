// Backend contract for the compatibility self-check (`run_compat_check`).

export type CompatLevel = "ok" | "warn" | "error";

export type CompatCheck = {
  id: string;
  level: CompatLevel;
  title: string;
  detail: string;
};

export type CompatReport = {
  level: CompatLevel;
  checks: CompatCheck[];
};

export const COMPAT_LEVEL_LABELS: Record<CompatLevel, string> = {
  ok: "一切正常",
  warn: "需要留意",
  error: "存在问题",
};
