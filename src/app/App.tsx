import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  GlassButton,
  GlassTabs,
  GlassCard,
} from "@/components/liquid-glass";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { Switch } from "@/components/liquid-glass/controls/Switch";
import { RangeSlider } from "@/components/liquid-glass/controls/RangeSlider";
import { lazy, Suspense } from "react";
import { CompatPanel } from "./components/CompatPanel";
import { OnboardingWizard } from "./components/OnboardingWizard";
import { ShortcutRecorder } from "./components/ShortcutRecorder";
import { checkForUpdates } from "./update-check";
import { useBeatUpShade } from "./useBeatUpShade";
import { useStatusText } from "./status-store";
import {
  defaults,
  MASK_WIDTH_MAX,
  resolveLanguage,
  type LanguageMode,
  SHORTCUT_ACTIONS,
  SHORTCUT_LABELS,
  GLOBAL_SHORTCUT_ACTIONS,
  applyTheme,
  type Settings,
} from "@/shared/settings";
import { LOCALES, t, type Locale } from "../shared/i18n";

// Both panels are only needed after a click (「关于」标签、新增预设)，先切出来按需加载。
const AboutPanel = lazy(() => import("./components/AboutPanel").then((m) => ({ default: m.AboutPanel })));
const PresetDialog = lazy(() => import("./components/PresetDialog").then((m) => ({ default: m.PresetDialog })));

// Tab labels stay as source strings: they are translated at render time so the
// language picked in Settings applies without rebuilding the module.
const MAIN_TABS = [
  { value: "console", label: "控制台" },
  { value: "appearance", label: "挡板外观" },
  { value: "shortcuts", label: "快捷键" },
  { value: "settings", label: "设置" },
  { value: "about", label: "关于" },
] as const;

/** Full names shown in the "following the system" hint. */
const LOCALE_LABELS: Record<Locale, string> = {
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  en: "English",
};

const APPEARANCE_TABS = [
  { value: "size", label: "位置与大小" },
  { value: "style", label: "颜色与图片" },
  { value: "presets", label: "宽度预设" },
] as const;

export function App() {
  const b = useBeatUpShade();
  const { settings, actions } = b;
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Set once the launch check finds something newer: drives the red dot on the
  // 关于 tab and the highlight on its install button.
  const [updateNotice, setUpdateNotice] = useState<string | null>(null);
  const [aboutVisited, setAboutVisited] = useState(false);

  useEffect(() => {
    if (b.activePage === "about") setAboutVisited(true);
  }, [b.activePage]);

  // "Follow the system" has to keep following while the window is open.
  useEffect(() => {
    if (settings.theme !== "system" || typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const repaint = () => applyTheme(settings.theme);
    media.addEventListener("change", repaint);
    repaint();
    return () => media.removeEventListener("change", repaint);
  }, [settings.theme]);

  const showUpdateDot = updateNotice !== null && !aboutVisited;
  const tabs = MAIN_TABS.map((tab) =>
    tab.value === "about"
      ? {
          ...tab,
          "aria-label": showUpdateDot ? t("关于（有新版本 V{ver}）", { ver: updateNotice ?? "" }) : undefined,
          label: (
            <span className="relative inline-block">
              {t(tab.label)}
              {showUpdateDot && (
                <span
                  aria-hidden="true"
                  className="absolute -top-[6px] -right-[9px] h-[6px] w-[6px] rounded-full bg-[#ff5a5f] shadow-[0_0_8px_rgba(255,90,95,0.9)] ring-2 ring-[#0d1120]"
                />
              )}
            </span>
          ),
        }
      : { ...tab, label: t(tab.label) },
  );

  const windowOptions = [
    { value: "", label: t("选择游戏窗口…") },
    ...b.targetWindows.map((w) => ({
      value: String(w.handle),
      label: (
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="min-w-0 flex-1 truncate">{w.isDefault ? "★ " : ""}{(w.title || t("无标题窗口")).slice(0, 18)}</span>
          <span className="shrink-0 text-[10px] text-[color:var(--tx-3)]">{w.processName || t("未知进程")}</span>
        </span>
      ),
    })),
  ];
  const selectedWindow = b.targetWindows.find((w) => w.selected);

  const resetDefaults = () => {
    actions.update({ width: defaults.width, height: defaults.height, position: defaults.position });
    actions.setStatus(t("已恢复默认设置"));
  };

  // One quiet check per launch: stays silent unless there is something newer to install.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await checkForUpdates(__APP_VERSION__);
      if (cancelled || result.kind !== "update") return;
      setUpdateNotice(result.latest);
      actions.setStatus(t("发现新版本 V{ver}，可在「关于」页更新", { ver: result.latest }));
    }, 2500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="app-shell">
      <header className="flex items-center gap-3 pb-0">
        <div className="logo-tile grid h-9 w-9 place-items-center text-base font-bold"><span>B</span></div>
        <div>
          <h1 className="text-[15px] font-extrabold tracking-tight">{t("激舞挡板 BeatUpShade")}</h1>
          <p className="mt-0.5 text-[11px] text-[color:var(--tx-3)]">{t("精准遮挡 · 专注视野 · 实时跟随")}</p>
        </div>
        <div className="ml-auto flex shrink-0 flex-col items-end gap-[3px]">
          <button
            type="button"
            disabled={b.runningAsAdmin}
            title={b.runningAsAdmin ? t("当前已以管理员身份运行") : t("以管理员身份重新启动后，挡板方可覆盖于游戏窗口之上；游戏内可直接操作，无需切回桌面。")}
            onClick={() => void b.actions.relaunchAsAdmin()}
            className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[10px] font-semibold transition-all duration-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 enabled:border-[color:var(--line-2)] enabled:bg-gradient-to-r enabled:from-[#7867ff]/30 enabled:to-[#4fb0ff]/25 enabled:text-[color:var(--tx-hi)] enabled:shadow-[0_2px_10px_rgba(120,103,255,0.25)] enabled:backdrop-blur-md enabled:hover:border-[color:var(--line-2)] enabled:hover:from-[#7867ff]/50 enabled:hover:to-[#4fb0ff]/40 enabled:hover:text-[color:var(--tx-hi)] enabled:hover:shadow-[0_4px_16px_rgba(120,103,255,0.4)]"
          >
            <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
              <path d="M8 1.5l2.1 4.26 4.69.68-3.39 3.3.8 4.67L8 12.27l-4.2 2.14.8-4.67-3.39-3.3 4.69-.68L8 1.5z" fill="currentColor" opacity="0.9" />
            </svg>
            {b.runningAsAdmin ? t("已以管理员身份运行") : t("以管理员身份重新启动")}
          </button>
          <button
            type="button"
            onClick={() => actions.update({ onboardingDone: false })}
            title={t("重新查看新手引导：功能概览、管理员权限、选择窗口、悬浮条与托盘、快捷键与配置")}
            aria-label={t("重新查看新手引导")}
            className="group inline-flex h-[16px] items-center gap-1 rounded-full border border-[color:var(--line-1)] bg-[color:var(--fill-1)] pl-1 pr-2 text-[9px] leading-none font-medium text-[color:var(--tx-3)] transition-colors hover:border-[color:var(--line-2)] hover:bg-[color:var(--fill-2)] hover:text-[color:var(--tx-hi)] focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c101b] focus-visible:outline-none"
          >
            <svg width="9" height="9" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0 opacity-80 transition-opacity group-hover:opacity-100">
              <circle cx="8" cy="8" r="6.4" stroke="currentColor" strokeWidth="1.4" />
              <path d="M6.35 6.15a1.7 1.7 0 1 1 2.4 1.72c-.5.22-.75.62-.75 1.13v.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="8" cy="11.5" r="0.85" fill="currentColor" />
            </svg>
            {t("新手引导")}
          </button>
        </div>
      </header>

      <GlassTabs
        aria-label={t("主导航")}
        options={tabs}
        value={b.activePage}
        onValueChange={b.setActivePage}
        size="sm"
        className="self-start"
      />

      <div className={b.activePage === "about" ? "workspace workspace-wide" : "workspace"}>
        <section className="primary-column">
          {b.activePage === "console" && (
            <>
              <GlassCard className="p-3.5">
                <span className="shell-eyebrow block font-bold uppercase tracking-[0.13em] text-[color:var(--accent)]">{t("跟随对象")}</span>
                <div className="mt-1">
                  <GlassSelect
                    aria-label={t("选择游戏窗口")}
                    label={t("游戏窗口")}
                    options={windowOptions}
                    value={selectedWindow ? String(selectedWindow.handle) : ""}
                    onValueChange={(next) => void actions.selectTargetWindow(next ? Number(next) : null)}
                    placeholder={t("选择游戏窗口…")}
                  />
                </div>
                <div className="mt-3 flex gap-2">
                  <GlassButton size="sm" className="h-8 flex-1 btn-label" onClick={actions.pickWindow}>{t("点选窗口")}</GlassButton>
                  <GlassButton size="sm" className="h-8 flex-1 btn-label" onClick={() => void actions.loadTargetWindows()}>{t("刷新")}</GlassButton>
                </div>
                <p className="shell-hint">{t("自动优先识别 audition.exe，其次 BeatWorld.exe；也可直接点选运行中的窗口。")}</p>
              </GlassCard>

              <GlassCard className="p-3.5">
                <span className="shell-eyebrow font-bold uppercase tracking-[0.13em] text-[color:var(--accent)]">{t("常用操作")}</span>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <GlassButton material="tinted" size="sm" className="accent-fill h-8 overflow-hidden btn-label" onClick={() => void actions.setOverlayVisible(true)}>{t("显示挡板")}</GlassButton>
                  <GlassButton size="sm" className="h-8 btn-label" onClick={() => void actions.setOverlayVisible(false)}>{t("隐藏挡板")}</GlassButton>
                  <GlassButton size="sm" className="h-8 btn-label" onClick={() => actions.applyAction("toggle-mini-toolbar")}>{t("悬浮条(F12)")}</GlassButton>
                  <GlassButton size="sm" className="h-8 btn-label" onClick={resetDefaults}>{t("恢复默认")}</GlassButton>
                </div>
                <p className="shell-hint">{t("恢复默认只重置宽度、高度与垂直位置。")}</p>
              </GlassCard>
            </>
          )}

          {b.activePage === "appearance" && (
            <GlassCard className="p-3.5">
              <GlassTabs
                aria-label={t("挡板外观分类")}
                options={APPEARANCE_TABS.map((tab) => ({ ...tab, label: t(tab.label) }))}
                value={b.activeSub}
                onValueChange={b.setActiveSub}
                size="xs"
                className="mb-3 w-full"
                itemClassName="flex-1"
              />

              {b.activeSub === "size" && (
                <div className="flex flex-col gap-3">
                  <RangeSlider
                    size="sm"
                    label={t("挡板垂直位置")}
                    value={settings.position}
                    min={65}
                    max={75}
                    step={0.1}
                    onChange={(v) => actions.update({ position: v })}
                    showValue
                  />
                  <RangeSlider
                    size="sm"
                    label={t("挡板高度")}
                    value={settings.height}
                    min={150}
                    max={250}
                    step={1}
                    onChange={(v) => actions.update({ height: v })}
                    showValue
                  />
                  <RangeSlider
                    size="sm"
                    label={t("挡板宽度（左右对称）")}
                    value={settings.width}
                    min={20}
                    max={MASK_WIDTH_MAX}
                    step={1}
                    onChange={(v) => { actions.update({ width: v }, false); actions.schedulePersist(); actions.showRulerTemporarily(); }}
                    showValue
                  />
                  <p className="shell-hint">{t("宽度可在右侧预览下方调节，左右两侧始终保持对称。")}</p>
                </div>
              )}

              {b.activeSub === "style" && (
                <div className="flex flex-col gap-3">
                  <RangeSlider
                    size="sm"
                    label={t("挡板不透明度")}
                    value={settings.opacity}
                    min={20}
                    max={100}
                    step={1}
                    onChange={(v) => actions.update({ opacity: v })}
                    showValue
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[color:var(--tx-1)]">{t("挡板颜色")}</span>
                    <label className="cursor-pointer" aria-label={t("选择挡板颜色")}>
                      <input
                        type="color"
                        aria-label={t("选择挡板颜色")}
                        value={settings.color}
                        onChange={(e) => actions.update({ color: e.target.value })}
                        className="h-8 w-16 cursor-pointer rounded-lg bg-transparent"
                      />
                    </label>
                  </div>
                  <Switch
                    label={t("纯色挡板")}
                    description={t("移除水印、纹理与高光，呈现单色，默认黑色")}
                    checked={settings.solidColor}
                    onChange={(checked) => actions.update({ solidColor: checked })}
                  />
                  <Switch
                    label={t("显示宽度刻度")}
                    description={t("选中挡板或调整宽度时，显示 300 px 刻度作为参照")}
                    checked={settings.showRuler}
                    onChange={(checked) => actions.update({ showRuler: checked })}
                  />
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs text-[color:var(--tx-1)]">{t("背景图片（PNG、SVG、JPEG、WebP、GIF、BMP）")}</span>
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/svg+xml,image/jpeg,image/webp,image/gif,image/bmp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (file.size > 1_500_000) { actions.setStatus(t("图片超过 1.5 MB，请选择较小的文件")); e.target.value = ""; return; }
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === "string") actions.update({ image: reader.result });
                          };
                          reader.readAsDataURL(file);
                          e.target.value = "";
                        }}
                      />
                      <GlassButton size="sm" onClick={() => fileInputRef.current?.click()}>{t("选择图片")}</GlassButton>
                      <span className="min-w-0 flex-1 truncate text-[11px] text-[color:var(--tx-2)]">
                        {settings.image ? t("已选择图片") : t("尚未选择")}
                      </span>
                      {settings.image && (
                        <GlassButton size="sm" onClick={() => actions.update({ image: null })}>{t("移除")}</GlassButton>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {b.activeSub === "presets" && (
                <PresetPanel b={b} onAdd={() => actions.openPresetEditor()} />
              )}
            </GlassCard>
          )}

          {b.activePage === "shortcuts" && (
            <GlassCard className="p-3.5">
              <div className="mb-2 flex items-baseline gap-3">
                <span className="shell-eyebrow shrink-0 whitespace-nowrap font-bold uppercase tracking-[0.13em] text-[color:var(--accent)]">{t("键盘操作")}</span>
                <h2 className="shrink-0 text-[12px] font-bold">{t("快捷键")}</h2>
              </div>
              <div className="flex flex-col">
                {SHORTCUT_ACTIONS.map((action) => (
                  <ShortcutRecorder
                    key={action}
                    label={t(SHORTCUT_LABELS[action])}
                    binding={settings.shortcuts[action]}
                    scope={GLOBAL_SHORTCUT_ACTIONS.includes(action) ? t("全局") : t("前台")}
                    onCapture={(binding) => actions.setShortcut(action, binding)}
                  />
                ))}
                <ShortcutRow label={t("选中挡板后调整宽度")} keys="← / →" />
                <ShortcutRow label={t("选中挡板后调整高度")} keys="↑ / ↓" />
                <ShortcutRow label={t("显示 / 隐藏悬浮条")} keys="F12" />
              </div>
              <div className="mt-2 border-t border-[color:var(--line-1)] pt-2">
                <Switch
                  label={t("启用快捷键")}
                  description={t("关闭后仅保留 F12")}
                  checked={settings.shortcutsEnabled}
                  onChange={(checked) => actions.update({ shortcutsEnabled: checked })}
                />
                <p className="shell-hint">{t("点击按键框后按新组合键，Esc 也可绑定；方向键固定微调挡板，F12 固定开关悬浮条。")}</p>
              </div>
            </GlassCard>
          )}

          {b.activePage === "settings" && (
            <>
            <GlassCard className="p-3">
              <div className="flex items-baseline gap-3">
                <span className="shell-eyebrow shrink-0 whitespace-nowrap font-bold uppercase tracking-[0.13em] text-[color:var(--accent)]">{t("使用偏好")}</span>
                <h2 className="shrink-0 text-[12px] font-bold">{t("设置")}</h2>
              </div>
              <div className="mt-2 flex flex-col gap-1.5">
                <Segmented<LanguageMode>
                  label={t("语言")}
                  hint={settings.language === "system" ? t("跟随系统（{lang}）", { lang: t(LOCALE_LABELS[resolveLanguage("system")]) }) : undefined}
                  value={settings.language}
                  options={[
                    { value: "system" as const, label: t("跟随系统") },
                    ...LOCALES.map((entry) => ({ value: entry.id, label: entry.short })),
                  ]}
                  onChange={(value) => actions.setLanguage(value)}
                />
                <Segmented
                  label={t("主题")}
                  value={settings.theme}
                  options={[
                    { value: "system" as const, label: t("跟随系统") },
                    { value: "light" as const, label: t("亮色") },
                    { value: "dark" as const, label: t("暗色") },
                  ]}
                  onChange={(value) => actions.update({ theme: value })}
                />
                <Switch
                  label={t("锁定位置")}
                  description={t("挡板不可拖动、不可微调")}
                  checked={settings.locked}
                  onChange={(checked) => actions.update({ locked: checked })}
                />
                <Switch
                  label={t("关闭按钮收至托盘")}
                  description={t("关闭仅隐藏，托盘继续工作")}
                  checked={settings.closeBehavior === "tray"}
                  onChange={(checked) => actions.update({ closeBehavior: checked ? "tray" : "quit" })}
                />
                <Switch
                  label={t("启动时显示悬浮条")}
                  description={t("随程序启动一同显示")}
                  checked={settings.miniToolbarAutoShowOnLaunch}
                  onChange={(checked) => actions.update({ miniToolbarAutoShowOnLaunch: checked })}
                />
                <Switch
                  label={t("最小化时显示悬浮条")}
                  description={t("最小化主窗口时自动显示")}
                  checked={settings.miniToolbarAutoShowOnMinimize}
                  onChange={(checked) => actions.update({ miniToolbarAutoShowOnMinimize: checked })}
                />
              </div>
            </GlassCard>

            <GlassCard className="p-3">
              <div className="flex items-baseline gap-3">
                <span className="shell-eyebrow shrink-0 whitespace-nowrap font-bold uppercase tracking-[0.13em] text-[color:var(--accent)]">{t("配置文件")}</span>
                <h2 className="shrink-0 text-[12px] font-bold">{t("导入 / 导出")}</h2>
              </div>
              <div className="mt-2 flex gap-2">
                <GlassButton size="sm" className="h-8 flex-1 btn-label" onClick={() => void actions.exportSettings()}>{t("导出配置")}</GlassButton>
                <GlassButton size="sm" className="h-8 flex-1 btn-label" onClick={() => void actions.importSettings()}>{t("导入配置")}</GlassButton>
              </div>
              <p className="shell-hint">{t("导出 JSON 可换机迁移；导入会覆盖并自动备份。")}</p>
            </GlassCard>
            </>
          )}

          {b.activePage === "about" && (
            <Suspense fallback={null}>
              <AboutPanel version={__APP_VERSION__} notice={updateNotice} onStatus={actions.setStatus} />
            </Suspense>
          )}

          <StatusLine />
        </section>

        <aside className="side-column">
          <GlassCard className="p-3">
            <div className="flex items-baseline justify-between">
              <span className="text-[12px] font-bold">{t("挡板预览")}</span>
              <span className={`text-[10px] ${b.overlayVisible ? "text-[color:var(--ok)]" : "text-[color:var(--tx-3)]"}`}>
                {b.overlayVisible ? t("实时") : t("已隐藏")}
              </span>
            </div>
            <div className="mt-1.5">
              <PreviewScreen settings={settings} />
            </div>
            <div className="mt-2 border-t border-[color:var(--line-1)] pt-1.5">
              <RangeSlider
                size="sm"
                label={t("挡板宽度")}
                value={settings.width}
                min={20}
                max={MASK_WIDTH_MAX}
                step={1}
                onChange={(v) => { actions.update({ width: v }, false); actions.schedulePersist(); actions.showRulerTemporarily(); }}
                showValue
              />
              <RangeSlider
                size="sm"
                label={t("挡板不透明度")}
                value={settings.opacity}
                min={20}
                max={100}
                step={1}
                onChange={(v) => actions.update({ opacity: v })}
                showValue
              />
            </div>
          </GlassCard>

          <GlassCard className="p-3.5">
            <CompatPanel
              report={b.compat}
              running={b.compatRunning}
              onRun={() => void actions.runCompatCheck()}
            />
          </GlassCard>
        </aside>
      </div>

      <footer className="flex items-center justify-between gap-2 border-t border-[color:var(--line-1)] pt-1.5 text-[10px] text-[color:var(--tx-3)]">
        <span className="shrink-0">V{__APP_VERSION__} · Designed by Jonlisin(煙嵐)</span>
        <span className="shrink-0">{t("设置仅保存在本机")}</span>
      </footer>

      <OnboardingWizard
        open={!settings.onboardingDone}
        runningAsAdmin={b.runningAsAdmin}
        onSelectWindow={() => actions.pickWindow()}
        onRelaunchAsAdmin={() => void actions.relaunchAsAdmin()}
        onFinish={() => actions.update({ onboardingDone: true })}
      />

      <Suspense fallback={null}>
        <PresetDialog
          open={b.presetDialogOpen}
          onOpenChange={actions.setPresetDialogOpen}
          presets={settings.presets}
          currentWidth={settings.width}
          onSubmit={(name, width, index) => actions.addOrUpdatePreset(name, width, index)}
        />
      </Suspense>
    </main>
  );
}

// Only this line re-renders when the status text changes.
function StatusLine() {
  const status = useStatusText();
  return (
    <p className="mt-auto pt-1 text-[11px] text-[color:var(--tx-2)]" role="status">
      {t(status)}
    </p>
  );
}


/** Compact pill switch used by the language and theme rows. */
function Segmented<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0 shrink">
        <span className="block truncate text-[11px] font-medium leading-tight text-[color:var(--tx-1)]">{label}</span>
        {hint && <span className="block text-[10px] leading-tight text-[color:var(--tx-3)]">{hint}</span>}
      </div>
      <div className="flex shrink-0 overflow-hidden rounded-full border border-[color:var(--line-1)] bg-[color:var(--fill-1)] p-[2px]">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={`whitespace-nowrap rounded-full px-[5px] py-[1px] text-[9px] font-medium transition-colors ${
              option.value === value
                ? "accent-fill shadow-[0_1px_6px_rgba(120,103,255,0.45)]"
                : "text-[color:var(--tx-2)] hover:text-[color:var(--tx-1)]"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ShortcutRow({ label, keys }: { label: string; keys: string }) {
  return (
    <div className="flex min-h-5 items-center justify-between border-b border-[color:var(--line-1)] py-1">
      <span className="text-[11px] text-[color:var(--tx-1)]">{label}</span>
      <kbd className="rounded-md border border-[color:var(--line-2)] bg-[color:var(--fill-2)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--accent-soft)]">{keys}</kbd>
    </div>
  );
}

function PreviewScreen({ settings }: { settings: Settings }) {
  // Same CSS variables / classes the real overlay window applies; the masks below
  // render with the actual `.shade-mask` styles, preview-scaled.
  const vars = {
    "--mask-position": `${settings.position}%`,
    "--mask-height": `${Math.max(18, settings.height / 3)}px`,
    "--mask-width": `${settings.width / 3}px`,
    "--mask-opacity-percent": `${settings.opacity}%`,
    "--mask-color": settings.color,
    "--mask-image": settings.image ? `url("${settings.image}")` : undefined,
  } as CSSProperties;
  const cls = [
    "pv-screen",
    settings.image ? "mask-has-image" : "",
    settings.solidColor ? "mask-solid-color" : "",
  ].join(" ");
  return (
    <div className={cls} style={vars}>
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 text-[color:var(--tx-2)]">
        <span className="text-[color:var(--tx-hi)]">{t("专注打激舞")}</span>
        <span className="text-[11px]">{t("清晰视野，不受干扰")}</span>
      </div>
      <div className="shade-mask shade-mask-left">
        <span className="shade-track" /><span className="shade-track" /><span className="shade-track" />
      </div>
      <div className="shade-mask shade-mask-right">
        <span className="shade-track" /><span className="shade-track" /><span className="shade-track" />
      </div>
    </div>
  );
}

function PresetPanel({ b, onAdd }: { b: ReturnType<typeof useBeatUpShade>; onAdd: () => void }) {
  const { settings, actions } = b;
  const visible = b.presetsExpanded ? settings.presets : settings.presets.slice(0, 10);
  // Local text drafts for each width input, so typing an intermediate value
  // like "190" or "182" is not clamped to 20 while still being entered.
  const [drafts, setDrafts] = useState<Record<number, string>>({});

  const draftWidth = (index: number, presetWidth: number) =>
    drafts[index] ?? String(presetWidth);

  const commitWidth = (index: number) => {
    const parsed = Number(drafts[index]);
    actions.updatePresetWidth(index, Number.isFinite(parsed) ? parsed : settings.presets[index].width);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-sm text-[color:var(--tx-1)]">{t("宽度预设")}</span>
        <GlassButton size="sm" onClick={onAdd}>{t("＋ 添加")}</GlassButton>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {visible.map((preset, index) => (
          <button
            key={index}
            type="button"
            className="flex h-8 min-w-0 flex-col items-center justify-center rounded-xl bg-[color:var(--fill-2)] px-0.5 text-[9px] hover:bg-[color:var(--fill-2)]"
            onClick={() => { actions.update({ width: preset.width }); actions.showRulerTemporarily(); }}
          >
            <span className="max-w-full truncate leading-tight">{t(preset.name || "预设")}</span>
            <small className="text-[7px] leading-tight text-[color:var(--accent-soft)]">{preset.width}px</small>
          </button>
        ))}
      </div>
      {settings.presets.length > 10 && (
        <GlassButton size="sm" onClick={() => b.setPresetsExpanded(!b.presetsExpanded)}>
          {b.presetsExpanded ? t("收起") : t("展开（{n} 个）", { n: settings.presets.length })}
        </GlassButton>
      )}
      <details className="rounded-xl bg-[color:var(--fill-2)] p-2.5">
        <summary className="cursor-pointer text-[12px] text-[color:var(--tx-2)]">{t("编辑预设名称与宽度")}</summary>
        <div className="mt-2 flex flex-col gap-1.5">
          {settings.presets.map((preset, index) => (
            <div key={preset.name + index} className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={24}
                value={preset.name}
                onChange={(e) => actions.updatePresetName(index, e.target.value)}
                className="h-8 min-w-0 flex-1 rounded-lg bg-[color:var(--fill-2)] px-2 text-[11px] text-[color:var(--tx-hi)] outline-none"
              />
              <input
                type="number"
                min={20}
                max={MASK_WIDTH_MAX}
                step={1}
                value={draftWidth(index, preset.width)}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [index]: e.target.value }))}
                onBlur={() => commitWidth(index)}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                onFocus={(e) => e.target.select()}
                className="preset-width-input h-8 w-[58px] min-w-0 rounded-lg bg-[color:var(--fill-2)] px-1.5 text-[11px] text-[color:var(--tx-hi)] outline-none"
              />
              <GlassButton
                size="sm"
                aria-label={t("删除预设")}
                className="h-8 w-8 shrink-0 rounded-lg px-0 text-[12px]"
                onClick={() => actions.deletePreset(index)}
              >
                ✕
              </GlassButton>
            </div>
          ))}
        </div>
      </details>
      <p className="text-[10px] text-[color:var(--tx-3)]">{t("默认包含一个 200 px 示例，可自行添加预设；宽度范围 20–500 px。")}</p>
    </div>
  );
}
