import { useEffect, useState } from "react";
import { GlassButton, GlassCard } from "@/components/liquid-glass";

type OnboardingWizardProps = {
  open: boolean;
  runningAsAdmin: boolean;
  onSelectWindow: () => void;
  onRelaunchAsAdmin: () => void;
  onFinish: () => void;
};

const STEPS = ["它能做什么", "管理员权限", "选好窗口"] as const;

/**
 * First-run guide. The three things new users trip over are "what does it even
 * do", "why does it ask for administrator" and "which window do I pick", so the
 * guide walks exactly those three in order and then never shows up again.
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
    // The scrim is deliberately opaque: the glass surfaces inside the card run
    // `backdrop-filter`, and a translucent scrim let them sample the buttons of
    // the main window behind the guide, which showed through as ghost shapes.
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#080b13] p-4">
      <GlassCard className="flex w-full max-w-[420px] flex-col gap-2.5 p-4">
        <div className="flex items-center justify-between">
          <span className="shell-eyebrow font-bold uppercase tracking-[0.13em] text-[#a89dff]">
            第 {step + 1} 步 / 共 {STEPS.length} 步
          </span>
          <div className="flex items-center gap-1">
            {STEPS.map((label, index) => (
              <span
                key={label}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: index === step ? 14 : 6,
                  background: index === step ? "#7867ff" : "rgba(255,255,255,0.18)",
                }}
              />
            ))}
          </div>
        </div>

        {step === 0 && (
          <div className="flex flex-col gap-2">
            <h2 className="text-[15px] font-bold text-white">只做一件事：帮你收窄视野</h2>
            <p className="text-[11px] leading-relaxed text-[#aeb3d2]">
              激舞挡板跟随你选定的游戏窗口，在左右两侧盖上对称挡板，缩短键位可视范围，减少干扰。
            </p>
            <ul className="flex flex-col gap-1 text-[11px] leading-snug text-[#c1c7dc]">
              <li>· 自动优先识别 audition.exe、BeatWorld.exe</li>
              <li>· 宽度、高度、垂直位置都能调，还能存成预设</li>
              <li>· 按 F12 调出迷你悬浮条，游戏里也能一键切档</li>
            </ul>
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-2">
            <h2 className="text-[15px] font-bold text-white">关键一步：以管理员身份运行</h2>
            <p className="text-[11px] leading-relaxed text-[#aeb3d2]">
              游戏窗口的层级高于普通程序。普通权限下，挡板会被游戏盖住，鼠标也点不到挡板。
            </p>
            <ul className="flex flex-col gap-1 text-[11px] leading-snug text-[#c1c7dc]">
              <li>· 点主窗口右上角的「以管理员身份运行」，系统弹窗点「是」</li>
              <li>· 也可以右键程序或快捷方式，选「以管理员身份运行」</li>
              <li>· 提权失败或取消都不影响普通使用，只是游戏内交互用不了</li>
            </ul>
            <div className="mt-0.5 flex items-center gap-2">
              {runningAsAdmin ? (
                <span className="text-[11px] font-semibold text-[#79d4a9]">✓ 当前已是管理员身份</span>
              ) : (
                <GlassButton size="sm" material="tinted" className="bg-[#7867ff] text-white" onClick={onRelaunchAsAdmin}>
                  现在提权重启
                </GlassButton>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-2">
            <h2 className="text-[15px] font-bold text-white">选好目标窗口就能开始</h2>
            <p className="text-[11px] leading-relaxed text-[#aeb3d2]">
              点「点选窗口」后，鼠标移到游戏窗口上点一下，挡板会立刻贴上去并跟随移动。
            </p>
            <div className="flex items-center gap-2">
              <GlassButton size="sm" onClick={onSelectWindow}>点选窗口</GlassButton>
              <span className="text-[10px] text-[#8b93ad]">也可以稍后在「控制台」页选择</span>
            </div>
            <p className="text-[10px] leading-snug text-[#8b93ad]">
              上手后记得：F3 显示 / 隐藏挡板，Esc 一键缩到最短，F12 调出悬浮条。所有键位都能在「快捷键」页改。
            </p>
          </div>
        )}

        <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <GlassButton size="sm" onClick={onFinish}>跳过引导</GlassButton>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <GlassButton size="sm" onClick={() => setStep((current) => current - 1)}>上一步</GlassButton>
            )}
            {last ? (
              <GlassButton size="sm" material="tinted" className="bg-[#7867ff] text-white" onClick={onFinish}>
                开始使用
              </GlassButton>
            ) : (
              <GlassButton size="sm" material="tinted" className="bg-[#7867ff] text-white" onClick={() => setStep((current) => current + 1)}>
                下一步
              </GlassButton>
            )}
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
