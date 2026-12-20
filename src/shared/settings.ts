// Shared settings types, normalization and preset helpers for BeatUpShade.

export type MiniToolbarPosition = {
  x: number;
  y: number;
};

export type WidthPreset = {
  name: string;
  width: number;
  usageCount: number;
  positionLocked: boolean;
};

export type PresetSortMode = "usage" | "manual" | "width-ascending" | "width-descending";

export type Settings = {
  height: number;
  width: number;
  opacity: number;
  position: number;
  color: string;
  image: string | null;
  presets: WidthPreset[];
  presetSort: PresetSortMode;
  miniToolbarPosition: MiniToolbarPosition | null;
  solidColor: boolean;
  locked: boolean;
  shortcutsEnabled: boolean;
  showRuler: boolean;
};

export type TargetWindow = {
  handle: number;
  title: string;
  processName: string;
  isDefault: boolean;
  selected: boolean;
};

export type PickerHighlight = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export const defaults: Settings = {
  height: 200,
  width: 200,
  opacity: 100,
  position: 68.7,
  color: "#000000",
  image: null,
  presets: [{ name: "默认", width: 200, usageCount: 0, positionLocked: false }],
  presetSort: "width-descending",
  miniToolbarPosition: null,
  solidColor: false,
  locked: false,
  shortcutsEnabled: true,
  showRuler: false,
};

export const STORAGE_KEY = "beat-up-shade-settings";
export const LEGACY_STORAGE_KEY = "screen-shade-settings";

/** The mask width range, everywhere: sliders, clamps and preset storage. */
export const MASK_WIDTH_MIN = 20;
export const MASK_WIDTH_MAX = 500;

/** Clamp a mask width to the supported range, rounded to whole pixels. */
export const clampMaskWidth = (width: number): number =>
  Math.round(Math.max(MASK_WIDTH_MIN, Math.min(MASK_WIDTH_MAX, Number(width) || MASK_WIDTH_MIN)));

export function normalizePresets(value: unknown): WidthPreset[] {
  if (!Array.isArray(value)) {
    return defaults.presets.map((preset) => ({ ...preset }));
  }
  return value.slice(0, 30).flatMap((item): WidthPreset[] => {
    if (!item || typeof item !== "object") return [];
    const preset = item as Partial<WidthPreset>;
    const width = Number(preset.width);
    if (!Number.isFinite(width)) return [];
    return [{
      name: typeof preset.name === "string" ? preset.name.slice(0, 24) : "自定义",
      width: clampMaskWidth(width),
      usageCount: Math.max(0, Math.floor(Number(preset.usageCount) || 0)),
      positionLocked: preset.positionLocked === true,
    }];
  });
}

export function normalizeSettings(value: unknown): Settings {
  if (!value || typeof value !== "object") {
    return { ...defaults, presets: defaults.presets.map((preset) => ({ ...preset })) };
  }
  const parsed = value as Partial<Settings>;
  const oldBuiltInPresetCount = Array.isArray(parsed.presets)
    && parsed.presets.length >= 10
    && parsed.presets.slice(0, 10).every((item, index) => {
      if (!item || typeof item !== "object") return false;
      const preset = item as Partial<WidthPreset>;
      return preset.name === `预设${index + 1}` && Number(preset.width) === (index + 1) * 50;
    });
  return {
    ...defaults,
    ...parsed,
    height: Math.max(150, Math.min(250, Number(parsed.height) || defaults.height)),
    width: clampMaskWidth(Number(parsed.width) || defaults.width),
    opacity: Math.max(20, Math.min(100, Number(parsed.opacity) || defaults.opacity)),
    position: Math.max(65, Math.min(75, Number(parsed.position) || defaults.position)),
    presets: oldBuiltInPresetCount
      ? [...defaults.presets.map((preset) => ({ ...preset })), ...normalizePresets(parsed.presets?.slice(10))]
      : normalizePresets(parsed.presets),
    presetSort: ["manual", "width-ascending", "width-descending"].includes(String(parsed.presetSort))
      ? parsed.presetSort as PresetSortMode
      : defaults.presetSort,
    miniToolbarPosition: parsed.miniToolbarPosition
      && Number.isFinite(parsed.miniToolbarPosition.x)
      && Number.isFinite(parsed.miniToolbarPosition.y)
      ? { x: parsed.miniToolbarPosition.x, y: parsed.miniToolbarPosition.y }
      : null,
    color: typeof parsed.color === "string" && /^#[\da-f]{6}$/i.test(parsed.color)
      ? parsed.color
      : defaults.color,
    image: typeof parsed.image === "string" && parsed.image.startsWith("data:image/")
      ? parsed.image
      : null,
    showRuler: typeof parsed.showRuler === "boolean" ? parsed.showRuler : defaults.showRuler,
  };
}

export function readSettings(): Settings {
  const saved = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!saved) return normalizeSettings(null);
  try {
    return normalizeSettings(JSON.parse(saved));
  } catch {
    return normalizeSettings(null);
  }
}

/** Apply settings as CSS custom properties / classes on the document root. */
export function applySettingsToRoot(settings: Settings): void {
  const root = document.documentElement;
  root.style.setProperty("--mask-height", `${settings.height}px`);
  root.style.setProperty("--mask-width", `${settings.width}px`);
  root.style.setProperty("--mask-ruler-position", `calc(${settings.position}% + ${settings.height / 2}px)`);
  root.style.setProperty("--mask-opacity-percent", `${settings.opacity}%`);
  root.style.setProperty("--mask-position", `${settings.position}%`);
  root.style.setProperty("--mask-color", settings.color);
  if (settings.image) {
    root.style.setProperty("--mask-image", `url("${settings.image}")`);
  } else {
    root.style.removeProperty("--mask-image");
  }
  root.classList.toggle("mask-has-image", Boolean(settings.image));
  root.classList.toggle("mask-solid-color", settings.solidColor);
  root.classList.toggle("shade-locked", settings.locked);
  root.classList.toggle("mask-ruler-enabled", settings.showRuler);
}

/** Pure sort: non-locked presets reordered by mode; locked ones keep their slots. */
export function sortPresets(presets: WidthPreset[], mode: PresetSortMode): WidthPreset[] {
  const unlocked = presets.filter((preset) => !preset.positionLocked);
  if (mode === "usage") {
    unlocked.sort((a, b) => b.usageCount - a.usageCount);
  } else if (mode === "width-ascending") {
    unlocked.sort((a, b) => a.width - b.width);
  } else if (mode === "width-descending") {
    unlocked.sort((a, b) => b.width - a.width);
  }
  let nextIndex = 0;
  return presets.map((preset) => (preset.positionLocked ? preset : unlocked[nextIndex++]));
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

export const clampPresetWidth = (width: number): number => clampMaskWidth(width);
