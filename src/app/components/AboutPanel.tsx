// The About page: what the program is, who made it, what it promises not to do, and the version
// it is running — plus the live release check that compares against the newest GitHub release.
// Two columns: identity + version on the left, acknowledgements and the author's statement on the
// right, so the whole page fits the fixed 552 × 552 window without scrolling.

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { GlassButton, GlassCard } from "@/components/liquid-glass";
import { cachedUpdateResult, checkForUpdates, describeProgress, installPendingUpdate, openReleasePage, type InstallProgress, type UpdateCheck } from "../update-check";

type AboutPanelProps = {
  version: string;
  /** Latest version found by the launch check, if any — highlights the action button. */
  notice?: string | null;
  onStatus: (message: string) => void;
};

/** Label/value line used by the identity and version blocks. */
function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] py-[2px] last:border-0">
      <span className="shrink-0 text-[10px] text-[#8f97b3]">{label}</span>
      <span className="min-w-0 truncate text-right text-[11px] font-semibold text-[#e2e5f2]" title={typeof children === "string" ? children : undefined}>
        {children}
      </span>
    </div>
  );
}

export function AboutPanel({ version, notice, onStatus }: AboutPanelProps) {
  const [phase, setPhase] = useState<"idle" | "checking" | "installing" | "settled">(() =>
    cachedUpdateResult() ? "settled" : "idle",
  );
  const [result, setResult] = useState<UpdateCheck | null>(() => cachedUpdateResult());
  const [progress, setProgress] = useState<InstallProgress | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => () => {
    alive.current = false;
  }, []);

  const runInstall = async (target: Extract<UpdateCheck, { kind: "update" }>) => {
    setPhase("installing");
    setInstallError(null);
    setProgress({ ratio: null, downloaded: 0, total: null });
    onStatus(`正在下载 V${target.latest}…`);
    try {
      await installPendingUpdate((next) => {
        if (!alive.current) return;
        setProgress(next);
        onStatus(describeProgress(next));
      });
      // installPendingUpdate relaunches the app; nothing after this runs in practice.
    } catch (error) {
      if (!alive.current) return;
      setPhase("settled");
      setProgress(null);
      const message = error instanceof Error ? error.message : "安装失败";
      setInstallError(`自动安装失败：${message}`);
      onStatus(`自动安装失败，请前往发布页手动下载（${message}）`);
    }
  };

  const runCheck = async () => {
    if (phase === "checking" || phase === "installing") return;
    if (result?.kind === "update") {
      if (result.canInstall) {
        await runInstall(result);
        return;
      }
      const opened = await openReleasePage(result.url);
      onStatus(opened ? `已在浏览器中打开 V${result.latest} 的发布页` : `请手动访问 ${result.url}`);
      return;
    }
    setPhase("checking");
    setInstallError(null);
    onStatus("正在检查更新…");
    const next = await checkForUpdates(version);
    if (!alive.current) return;
    setResult(next);
    setPhase("settled");
    onStatus(
      next.kind === "update"
        ? `发现新版本 V${next.latest}`
        : next.kind === "latest"
          ? "检查完成"
          : next.message,
    );
  };

  const badge =
    phase === "checking"
      ? { text: "检查中", tone: "text-[#aab2cc]" }
      : phase === "installing"
        ? { text: "安装中", tone: "text-[#c3b6ff]" }
        : result?.kind === "update"
          ? { text: "有新版本", tone: "text-[#c3b6ff]" }
          : result?.kind === "latest"
            ? { text: "已是最新", tone: "text-[#79d4a9]" }
            : result?.kind === "error"
              ? { text: "检查未通过", tone: "text-[#e6a3a3]" }
              : null;

  const actionLabel =
    phase === "checking"
      ? "检查中…"
      : phase === "installing"
        ? progress?.ratio != null
          ? `安装中 ${Math.round(progress.ratio * 100)}%`
          : "安装中…"
        : result?.kind === "update"
          ? result.canInstall
            ? `更新到 V${result.latest}`
            : `前往下载 V${result.latest}`
          : result?.kind === "latest"
            ? "再次检查"
            : result?.kind === "error"
              ? "重试"
              : "检查更新";

  const hint =
    phase === "checking"
      ? "正在连接 GitHub Releases…"
      : phase === "installing"
        ? progress
          ? `${describeProgress(progress)}，完成后自动重启`
          : "正在准备安装…"
        : result?.kind === "update"
          ? result.canInstall
            ? "一键下载并安装，完成后自动重启"
            : "该版本未附带自动更新包，将打开下载页"
          : result?.kind === "latest"
            ? `当前已是最新版本（V${version}）`
            : result?.kind === "error"
              ? result.message
              : "版本信息来自 GitHub Releases";

  return (
    <div className="grid grid-cols-[minmax(0,206px)_minmax(0,1fr)] items-start gap-2">
      <div className="flex min-w-0 flex-col gap-2">
        <GlassCard className="p-2.5">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#7867ff] text-sm font-bold text-white">B</div>
            <div className="min-w-0">
              <p className="truncate text-[12px] font-extrabold tracking-tight">
                激舞挡板 <span className="font-normal text-[#aeb3d2]">BeatUpShade</span>
              </p>
              <p className="mt-0.5 text-[9px] text-[#8992a8]">精准遮挡 · 专注视野</p>
            </div>
          </div>
          <div className="mt-2">
            <InfoRow label="程序名称">激舞挡板（BeatUpShade）</InfoRow>
            <InfoRow label="作者">Jonlisin（煙嵐）</InfoRow>
            <InfoRow label="协作">Ella（妙妙）</InfoRow>
            <InfoRow label="仓库">https://github.com/jonlisin/BeatUpShade</InfoRow>
            <InfoRow label="开源许可">MIT License</InfoRow>
          </div>
        </GlassCard>

        <GlassCard className="p-2.5">
          <div className="flex items-center justify-between">
            <span className="shell-eyebrow font-bold uppercase tracking-[0.13em] text-[#a89dff]">版本信息</span>
            {badge && <span className={`text-[9.5px] font-semibold ${badge.tone}`}>{badge.text}</span>}
          </div>
          <div className="mt-1.5">
            <InfoRow label="版本号">V{version}</InfoRow>
            <InfoRow label="版本类型">正式版</InfoRow>
            <InfoRow label="运行环境">Windows 10/11 x64</InfoRow>
          </div>
          {(() => {
            // Highlighted whenever a newer release is known: solid accent instead of glass,
            // plus a pulsing dot so it reads as "something to do here".
            const highlight = result?.kind === "update" || (phase === "idle" && Boolean(notice));
            return (
              <GlassButton
                size="sm"
                material={highlight ? "tinted" : undefined}
                className={`mt-2 w-full ${highlight ? "overflow-hidden bg-[#7867ff] text-white shadow-[0_4px_16px_rgba(120,103,255,0.45)] hover:brightness-110" : ""}`}
                disabled={phase === "checking" || phase === "installing"}
                onClick={runCheck}
              >
                <span className="flex items-center justify-center gap-1.5">
                  {highlight && <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-white/90" />}
                  {actionLabel}
                </span>
              </GlassButton>
            );
          })()}
          {phase === "installing" && (
            <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#b6abff] transition-[width] duration-200"
                style={{ width: `${progress?.ratio != null ? Math.round(progress.ratio * 100) : 8}%` }}
              />
            </div>
          )}
          <p className="mt-1.5 line-clamp-2 text-[9.5px] leading-[1.45] text-[#9da5c2]">{hint}</p>
          {installError && <p className="mt-1 line-clamp-2 text-[9.5px] leading-[1.45] text-[#e6a3a3]">{installError}</p>}
        </GlassCard>
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <GlassCard className="p-2.5">
          <span className="shell-eyebrow font-bold uppercase tracking-[0.13em] text-[#a89dff]">特别鸣谢</span>
          <p className="mt-1 text-[10.5px] leading-[1.7] text-[#b6bdd4]">
            liquid-glass 玻璃组件库（MIT）、Tauri 2 与 WebView2、React 19、Tailwind CSS v4 的开发者与维护者，
            以及一路试用、反馈问题并提出建议的每一位玩家。
          </p>
        </GlassCard>

        <GlassCard className="p-2.5">
          <span className="shell-eyebrow font-bold uppercase tracking-[0.13em] text-[#a89dff]">项目说明与作者声明</span>
          <p className="mt-1 text-[10.5px] leading-[1.7] text-[#b6bdd4]">
            <b className="text-[#e2e5f2]">项目说明：</b>
            跟随所选窗口，在左右两侧显示对称挡板，缩短可视键位范围、减少视觉干扰。程序完全本地运行，
            不读取游戏数据，除检查更新外不产生网络请求。
          </p>
          <p className="mt-1.5 text-[10.5px] leading-[1.7] text-[#b6bdd4]">
            <b className="text-[#e2e5f2]">作者声明：</b>
            本程序仅做视野遮挡，不修改游戏文件、不注入游戏进程、不提供任何自动操作或作弊功能，
            与 Audition 及其发行方无关。软件按「现状」提供，使用风险自负；请勿用于商业倒卖，
            转载或再分发时请保留原作者与许可信息。
          </p>
          <p className="mt-1.5 text-[9.5px] leading-[1.6] text-[#9da5c2]">
            版本检查只读取 GitHub Releases 的公开版本信息，不上传任何本机数据。
          </p>
        </GlassCard>
      </div>
    </div>
  );
}
