// Glass surfaces paint what is *behind* them from a snapshot the engine gathers, so a glass
// only looks right while it knows the page underneath has changed. The engine listens to
// theme, scale and scroll, but not to the DOM tree itself: a panel that closes, a wizard that
// gets unmounted or a tab that swaps its body leaves the dismissed content sitting on the
// cards — faint text and highlights from something that is no longer there — until an
// unrelated repaint happens to wipe it.
//
// Toggling an inert custom property on <html> reuses the engine's own invalidation path, which
// already watches the root element's attributes, so the fix needs no change inside the engine.
// A burst of mutations (React unmounting a whole tree) collapses into one repaint, and an idle
// page costs nothing because no observer callback runs without a DOM change.
const GLASS_OWN = "[data-glass-host]";
const REV = "--glass-page-rev";

let pending = 0;

const repaintGlass = (): void => {
  pending = 0;
  document.documentElement.style.setProperty(REV, String(performance.now()));
};

const onRecords = (records: MutationRecord[]): void => {
  if (pending) return;
  for (const record of records) {
    const target = record.target instanceof Element ? record.target : record.target.parentElement;
    // The engine mounts and unmounts its canvases inside the glass hosts; that churn is its own.
    if (!target || target.closest(GLASS_OWN)) continue;
    const content = [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element);
    if (!content) continue;
    pending = window.setTimeout(repaintGlass, 60);
    return;
  }
};

/** Watches the page for content swaps and asks the glass engine to re-gather behind it. */
export function installGlassRepaint(): void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
  new MutationObserver(onRecords).observe(document.body, { childList: true, subtree: true });
}
