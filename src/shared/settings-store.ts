// Mutable settings store shared by the native overlay and mini-toolbar windows.

import {
  type Settings,
  type PresetSortMode,
  applySettingsToRoot,
  normalizeSettings,
  readSettings,
  resolveLanguage,
  sortPresets,
  STORAGE_KEY,
} from "./settings";
import { isTauri, invokeTauri, commands, emitTauri, events } from "./tauri";
import { setLocale, t } from "./i18n";

export type SettingsStore = {
  settings: Settings;
  applyRoot: () => void;
  save: () => void;
  broadcast: () => void;
  load: () => Promise<void>;
};

export function createSettingsStore(): SettingsStore {
  const settings = readSettings();
  setLocale(resolveLanguage(settings.language));

  function applyRoot(): void {
    // The language lives in the same file as the theme, and every window keeps a copy
    // of it: re-reading it here is what makes a change made in the main window reach
    // the already-open mini toolbar and preset editor.
    setLocale(resolveLanguage(settings.language));
    applySettingsToRoot(settings);
  }

  function save(): void {
    setLocale(resolveLanguage(settings.language));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (error) {
      console.error(t("设置保存失败："), error);
    }
    if (isTauri) {
      invokeTauri(commands.saveSettings, {
        settings: { ...settings, languageResolved: resolveLanguage(settings.language) },
      }).catch((error: unknown) => {
        console.error(t("保存配置文件失败："), error);
      });
    }
    applyRoot();
  }

  function broadcast(): void {
    if (!isTauri) return;
    emitTauri(events.settings, settings).catch((error: unknown) => {
      console.error(t("同步设置失败："), error);
    });
  }

  async function load(): Promise<void> {
    if (isTauri) {
      try {
        const saved = await invokeTauri<Settings | null>(commands.loadSettings);
        if (saved) {
          const normalized = normalizeSettings(saved);
          if (settings.presetSort !== normalized.presetSort) {
            // keep current toolbar position on the toolbar window
          }
          Object.assign(settings, normalized);
          if (settings.presetSort === "width-ascending" || settings.presetSort === "width-descending") {
            settings.presets = sortPresets(settings.presets, settings.presetSort as PresetSortMode);
          }
          localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        }
      } catch (error) {
        console.error(t("读取配置文件失败："), error);
      }
    }
    save();
    broadcast();
  }

  applyRoot();
  return { settings, applyRoot, save, broadcast, load };
}
