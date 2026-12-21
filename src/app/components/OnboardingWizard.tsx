import { useEffect, useState, type ReactNode } from "react";

type OnboardingWizardProps = {
  open: boolean;
  runningAsAdmin: boolean;
  onSelectWindow: () => void;
  onRelaunchAsAdmin: () => void;
  onFinish: () => void;
};

const STEPS = [
  "它能做什么",
  "管理员权限",
  "选好窗口",
  "悬浮条与托盘",
  "快捷键与配置",
] as const;

/**
 * First-run guide, five short pages.
 *
 * Deliberately built from plain elements. The liquid-glass button draws its
 * backdrop into a WebGL canvas, and inside a `position: fixed` overlay whose
 * coordinates it reads wrong it painted a copy of the button's own pixels a few
 * pixels away: a warped blob with a peak and a doubled label. That is a canvas
 * sampling problem, not a `pull` one, so nothing here runs glass — the card and
 * the pills are CSS only, and the guide stays that way.
 *
 * The card never scrolls: each page is short enough for the 552 × 552 main window.
 */
export function OnboardingWizard({
  open,
  runningAsAdmin,
  onSelectWindow,
  onRelaunchAsAdmin,
  onFinish,
}: OnboardingWizardProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  if (!open) return null;

  const last = step === STEPS.length - 1;

  return (
    // Opaque, too: nothing of the main window is meant to show through the guide.
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#080b13] p-3">
      <div className="flex w-full max-w-[430px] flex-col gap-2 rounded-[24px] border border-white/10 bg-gradient-to-b from-[#151c2a] to-[#0d121c] p-4 shadow-[0_20px_60px_rgba(0,0,0,0.6)]">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-[0.13em] text-[#a89dff]">
            第 {step + 1} 步 / 共 {STEPS.length} 步
          </span>
          <div className="flex items-center gap-1">
            {STEPS.map((label, index) => (
              <span
                key={label}
                className="h-1.5 rounded-full transition-all duration-200"
                style={{
                  width: index === step ? 14 : 6,
                  background: index === step ? "#7867ff" : "rgba(255,255,255,0.18)",
                }}
              />
            ))}
          </div>
        </div>

        {step === 0 && (
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[15px] font-bold text-white">只做一件事：帮你收窄视野</h2>
            <p className="text-[11px] leading-relaxed text-[#aeb3d2]">
              激舞挡板跟随你选定的游戏窗口，在左右两侧盖上对称挡板，缩短键位可视范围，减少干扰。
            </p>
            <ul className="flex flex-col gap-1 text-[11px] leading-snug text-[#c1c7dc]">
              <li>· 自动优先识别 audition.exe、BeatWorld.exe</li>
              <li>· 宽度 20–500 px、高度、垂直位置都能调，常用的存成预设</li>
              <li>· 挡板可用纯色或贴自己的背景图，还能临时打开宽度刻度对齐</li>
            </ul>
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[15px] font-bold text-white">关键一步：以管理员身份运行</h2>
            <p className="text-[11px] leading-relaxed text-[#aeb3d2]">
              游戏窗口的层级高于普通程序。普通权限下，挡板会被游戏盖住，鼠标也点不到挡板。
            </p>
            <ul className="flex flex-col gap-1 text-[11px] leading-snug text-[#c1c7dc]">
              <li>· 点主窗口右上角的「以管理员身份运行」，系统弹窗点「是」</li>
              <li>· 也可以右键程序或快捷方式，选「以管理员身份运行」</li>
              <li>· 取消提权不影响普通使用，只是游戏内点不到挡板</li>
              <li>· 提权重启后设置、预设和快捷键都会保留</li>
            </ul>
            <div className="mt-0.5 flex items-center gap-2">
              {runningAsAdmin ? (
                <span className="text-[11px] font-semibold text-[#79d4a9]">✓ 当前已是管理员身份</span>
              ) : (
                <GuideButton variant="primary" onClick={onRelaunchAsAdmin}>现在提权重启</GuideButton>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[15px] font-bold text-white">选好目标窗口就能开始</h2>
            <p className="text-[11px] leading-relaxed text-[#aeb3d2]">
              点「点选窗口」后，鼠标移到游戏窗口上点一下，挡板会立刻贴上去并跟随移动。
            </p>
            <ul className="flex flex-col gap-1 text-[11px] leading-snug text-[#c1c7dc]">
              <li>· 游戏换窗口、重开也不用重新选，挡板会自己跟上</li>
              <li>· 挡板选中后可用方向键微调宽度和高度，5 秒无操作自动取消选中</li>
            </ul>
            <div className="mt-0.5 flex items-center gap-2">
              <GuideButton onClick={onSelectWindow}>点选窗口</GuideButton>
              <span className="text-[10px] text-[#8b93ad]">也可以稍后在「控制台」页选择</span>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[15px] font-bold text-white">主窗口收起来也能调：悬浮条与托盘</h2>
            <p className="text-[11px] leading-relaxed text-[#aeb3d2]">
              玩游戏时不必来回切窗口。迷你悬浮条一行放预设和常用开关，托盘菜单管得住整个程序。
            </p>
            <ul className="flex flex-col gap-1 text-[11px] leading-snug text-[#c1c7dc]">
              <li>· 按 F12 随时显示 / 隐藏迷你悬浮条</li>
              <li>· 「设置」里可让它随程序启动自动出现，或最小化主窗口时自动出现</li>
              <li>· 关闭按钮默认退出；可改成隐藏到托盘，托盘图标继续工作</li>
              <li>· 托盘菜单能切挡板显隐、套用预设、导入导出配置</li>
            </ul>
          </div>
        )}

        {step === 4 && (
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[15px] font-bold text-white">快捷键与配置，按自己的习惯来</h2>
            <p className="text-[11px] leading-relaxed text-[#aeb3d2]">
              默认 F3 显示 / 隐藏挡板，Esc 一键缩到最短宽度，Ctrl+N 加预设，F12 调出悬浮条。
            </p>
            <ul className="flex flex-col gap-1 text-[11px] leading-snug text-[#c1c7dc]">
              <li>· 「快捷键」页可逐个改，Esc 本身也能当快捷键；录制中点「取消」放弃</li>
              <li>· 配置可导出成 JSON，换电脑或分享给朋友后导入</li>
              <li>· 控制台的「兼容性」会检查 DPI 缩放、全屏独占等需要留意的地方</li>
            </ul>
          </div>
        )}

        <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <GuideButton onClick={onFinish}>跳过引导</GuideButton>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <GuideButton onClick={() => setStep((current) => current - 1)}>上一步</GuideButton>
            )}
            {last ? (
              <GuideButton variant="primary" onClick={onFinish}>开始使用</GuideButton>
            ) : (
              <GuideButton variant="primary" onClick={() => setStep((current) => current + 1)}>下一步</GuideButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A plain pill with the app's button silhouette, colour and press feedback, drawn
 * with gradients and shadows only — no glass canvas, see the note on the wizard.
 */
function GuideButton({
  children,
  variant = "ghost",
  onClick,
}: {
  children: ReactNode;
  variant?: "ghost" | "primary";
  onClick: () => void;
}) {
  const skin = variant === "primary"
    ? "border-[#8d7dff]/60 bg-[linear-gradient(180deg,#8b78ff,#6a55f5)] text-white shadow-[0_4px_16px_rgba(120,103,255,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-110"
    : "border-white/15 bg-white/[0.06] text-[#e2e6f5] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-white/[0.12]";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-full border px-4 text-[12px] font-semibold whitespace-nowrap outline-none transition duration-150 select-none active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d121c] ${skin}`}
    >
      {children}
    </button>
  );
}
