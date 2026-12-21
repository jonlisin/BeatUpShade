// Accelerator helpers shared by the shortcut recorder and the window key handler.

/** True while a keycap is recording, so a global shortcut firing mid-recording
 *  does not also trigger its action. */
export const captureState = { active: false };

const MODIFIER_KEYS = new Set(["Control", "Alt", "Shift", "Meta", "OS", "CapsLock", "NumLock", "ScrollLock"]);

/** Keys the mask tweak owns; they cannot be bound to an action. */
const RESERVED_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"]);

const NAMED_KEYS: Record<string, string> = {
  Escape: "Esc",
  " ": "Space",
  Enter: "Enter",
  Backspace: "Backspace",
  Delete: "Delete",
  Insert: "Insert",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
};

/**
 * Build an accelerator string (`Ctrl+Shift+B`, `F3`, `Esc`) from a key event.
 * Returns `null` while only modifiers are held, or for keys reserved by the
 * arrow-key mask tweak.
 */
export function bindingFromEvent(event: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null;
  if (RESERVED_KEYS.has(event.key)) return null;

  let key: string | null = null;
  if (/^F([1-9]|1\d|2[0-4])$/.test(event.key)) {
    key = event.key;
  } else if (NAMED_KEYS[event.key]) {
    key = NAMED_KEYS[event.key];
  } else if (/^[a-z]$/i.test(event.key)) {
    key = event.key.toUpperCase();
  } else if (/^[0-9]$/.test(event.key)) {
    key = event.key;
  } else if (/^[-=[\]\\;',./`]$/.test(event.key)) {
    key = event.key;
  }
  if (!key) return null;

  const parts: string[] = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");
  if (event.metaKey) parts.push("Super");
  parts.push(key);
  return parts.join("+");
}

/** Whether a live key event matches a stored accelerator. */
export function matchesBinding(event: KeyboardEvent, binding: string): boolean {
  const pressed = bindingFromEvent(event);
  return pressed !== null && pressed.toLowerCase() === binding.trim().toLowerCase();
}

/** Accelerators only take effect while the "enable shortcuts" switch is on. */
export function isBindableConflict(bindings: Record<string, string>, action: string, binding: string): string | null {
  const normalized = binding.trim().toLowerCase();
  for (const [key, value] of Object.entries(bindings)) {
    if (key !== action && value.trim().toLowerCase() === normalized) return key;
  }
  return null;
}
