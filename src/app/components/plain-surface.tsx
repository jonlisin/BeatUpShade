import { useEffect, type ReactNode } from "react";

/**
 * Solid-glass surfaces for modal overlays.
 *
 * The app's real glass (components/liquid-glass) draws its backdrop into a WebGL
 * canvas. Inside a `position: fixed` overlay that canvas reads the wrong sampling
 * coordinates and paints a displaced copy of whatever sits on it — a warped blob
 * with a peak and a doubled label. Until that is fixed in the engine, anything
 * that lives in an overlay uses these instead: the same silhouette, colour and
 * depth, built from the theme tokens (see `.plain-panel` in app.css), so the
 * surfaces follow the light and dark themes like the rest of the window.
 */

/** A glass panel: soft top sheen, a light hairline along the top edge, deep cast shadow. */
export function PlainPanel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`plain-panel relative isolate overflow-hidden rounded-[24px] ${className}`}>
      {/* The room, caught on the upper glass: a wide, very soft pool of light. */}
      <span
        aria-hidden
        className="plain-panel-glow pointer-events-none absolute -top-16 left-4 h-28 w-[calc(100%-2rem)] rounded-[50%]"
      />
      {/* The lit edge along the top, fading out at both ends. */}
      <span aria-hidden className="plain-panel-edge pointer-events-none absolute inset-x-0 top-0 h-px" />
      {children}
    </div>
  );
}

/**
 * A pill button on the same CSS glass skin as the rest of the app: `ghost` is a
 * pane of glass, `primary` keeps its accent fill and only borrows the sheen and
 * the press.
 */
export function PlainPill({
  children,
  variant = "ghost",
  onClick,
  className = "",
  disabled = false,
}: {
  children: ReactNode;
  variant?: "ghost" | "primary";
  onClick: () => void;
  className?: string;
  disabled?: boolean;
}) {
  const skin = variant === "primary"
    ? "hit-sheen border border-[#8d7dff]/60 bg-[linear-gradient(180deg,#8b78ff,#6a55f5)] text-white shadow-[0_4px_16px_rgba(120,103,255,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-110"
    : "hit-glass text-[color:var(--tx-1)] hover:text-[color:var(--tx-hi)]";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-full px-4 text-[13px] font-semibold whitespace-nowrap outline-none select-none disabled:cursor-not-allowed disabled:opacity-40 ${skin} ${className}`}
    >
      {children}
    </button>
  );
}

/** A modal frame for overlays: dim backdrop, panel in the middle, Escape and backdrop close. */
export function PlainDialog({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    // Tells the global handler to leave Escape alone while a dialog is up.
    document.body.dataset.modal = "1";
    return () => {
      window.removeEventListener("keydown", onKey);
      delete document.body.dataset.modal;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden p-4"
      style={{ background: "var(--veil)" }}
      onClick={onClose}
    >
      <div className="w-full max-w-[420px]" onClick={(event) => event.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
