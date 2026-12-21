import { useEffect, useState } from "react";
import { GlassButton, GlassCard } from "@/components/liquid-glass";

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
 * First-run guide. New users trip over "what does it even do", "why does it ask
 * for administrator" and "which window do I pick"; after that the mini toolbar,
 * the tray and the shortcut rebinding are the parts they never find on their own,
 * so the guide walks all five and then never shows up again.
 *
 * The buttons here pass `pull={false}`: glass buttons normally stretch after a
 * held pointer, and inside this modal a pull interrupted by a step change was left
 * on screen as a warped, doubled-label blob. A guide button should just stay put.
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
      <GlassCard className="flex max-h-full w-full max-w-[420px] flex-col gap-2.5 overflow-y-auto p-4">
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
              <li>· 宽度 20–500 px、高度、垂直位置都能调，常用的存成预设</li>
              <li>· 挡板可用纯色或贴自己的背景图，还能临时打开宽度刻度对齐</li>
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
              <li>· 提权重启后设置、预设和快捷键都会保留</li>
            </ul>
            <div className="mt-0.5 flex items-center gap-2">
              {runningAsAdmin ? (
                <span className="text-[11px] font-semibold text-[#79d4a9]">✓ 当前已是管理员身份</span>
              ) : (
                <GlassButton
                  size="sm"
                  material="tinted"
                  pull={false}
                  className="bg-[#7867ff] text-white"
                  onClick={onRelaunchAsAdmin}
                >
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
            <ul className="flex flex-col gap-1 text-[11px] leading-snug text-[#c1c7dc]">
              <li>· 游戏换窗口、重开也不用重新选，挡板会自己跟上</li>
              <li>· 挡板选中后可用方向键微调宽度和高度，5 秒无操作自动取消选中</li>
            </ul>
            <div className="flex items-center gap-2">
              <GlassButton size="sm" pull={false} onClick={onSelectWindow}>点选窗口</GlassButton>
              <span className="text-[10px] text-[#8b93ad]">也可以稍后在「控制台」页选择</span>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-2">
            <h2 className="text-[15px] font-bold text-white">主窗口收起来也能调：悬浮条与托盘</h2>
            <p className="text-[11px] leading-relaxed text-[#aeb3d2]">
              玩游戏时不必来回切窗口。迷你悬浮条一行放预设和常用开关，托盘菜单管得住整个程序。
            </p>
            <ul className="flex flex-col gap-1 text-[11px] leading-snug text-[#c1c7dc]">
              <li>· 按 F12 随时显示 / 隐藏迷你悬浮条</li>
              <li>· 「设置」里可让它随程序启动自动出现，或最小化主窗口时自动出现</li>
              <li>· 关闭按钮默认退出程序；可在「设置」里改成隐藏到托盘，托盘图标继续工作</li>
              <li>· 托盘菜单能切挡板显隐、套用预设、导入导出配置</li>
            </ul>
          </div>
        )}

        {step === 4 && (
          <div className="flex flex-col gap-2">
            <h2 className="text-[15px] font-bold text-white">快捷键与配置，按自己的习惯来</h2>
            <p className="text-[11px] leading-relaxed text-[#aeb3d2]">
              默认 F3 显示 / 隐藏挡板，Esc 一键缩到最短宽度，Ctrl+N 加预设，F12 调出悬浮条。
            </p>
            <ul className="flex flex-col gap-1 text-[11px] leading-snug text-[#c1c7dc]">
              <li>· 「快捷键」页可逐个改，Esc 本身也能当快捷键；录制中点「取消」放弃</li>
              <li>· 配置可导出成 JSON，换电脑或分享给朋友后导入，预设、外观、快捷键一起搬</li>
              <li>· 控制台的「兼容性」会检查 DPI 缩放、全屏独占等需要留意的地方</li>
            </ul>
            <p className="text-[10px] leading-snug text-[#8b93ad]">
              建议先按 F3 看一次挡板效果，再回来微调宽度和位置。
            </p>
          </div>
        )}

        <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <GlassButton size="sm" pull={false} onClick={onFinish}>跳过引导</GlassButton>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <GlassButton size="sm" pull={false} onClick={() => setStep((current) => current - 1)}>上一步</GlassButton>
            )}
            {last ? (
              <GlassButton size="sm" material="tinted" pull={false} className="bg-[#7867ff] text-white" onClick={onFinish}>
                开始使用
              </GlassButton>
            ) : (
              <GlassButton size="sm" material="tinted" pull={false} className="bg-[#7867ff] text-white" onClick={() => setStep((current) => current + 1)}>
                下一步
              </GlassButton>
            )}
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
