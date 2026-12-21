import { useEffect, type ReactNode } from "react";

/**
 * Solid-glass surfaces for modal overlays.
 *
 * The app's real glass (components/liquid-glass) draws its backdrop into a WebGL
 * canvas. Inside a `position: fixed` overlay that canvas reads the wrong sampling
 * coordinates and paints a displaced copy of whatever sits on it — a warped blob
 * with a peak and a doubled label. Until that is fixed in the engine, anything
 * that lives in an overlay uses these instead: the same silhouette, colour and
 * depth, built from gradients, inset highlights and shadows, with no canvas.
 */

/** A dark glass panel: soft top sheen, a light hairline along the top edge, deep cast shadow. */
export function PlainPanel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`relative isolate overflow-hidden rounded-[24px] border border-white/12 bg-[linear-gradient(180deg,#171e2e_0%,#0e1320_58%,#0b0f1a_100%)] shadow-[0_24px_60px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.10)] ${className}`}
    >
      {/* The room, caught on the upper glass: a wide, very soft pool of light. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -top-16 left-4 h-28 w-[calc(100%-2rem)] rounded-[50%] bg-[radial-gradient(closest-side,rgba(150,165,255,0.22),transparent)]"
      />
      {/* The lit edge along the top, fading out at both ends. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.28),transparent)]"
      />
      {children}
    </div>
  );
}

/**
 * A glass pill. The gloss is three static layers clipped to the pill: a fill that
 * darkens toward the bottom, a bright band across the upper half, and a 1px inner
 * ring that reads as the rounded edge of the glass. `primary` is the tinted
 * variant, taking its colour from the app's accent.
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
    ? "border-[#a99cff]/45 bg-[linear-gradient(180deg,#9483ff_0%,#7261f7_52%,#5f4ceb_100%)] text-white shadow-[0_6px_18px_rgba(112,92,255,0.42),inset_0_-2px_6px_rgba(48,32,140,0.32)] hover:brightness-[1.08]"
    : "border-white/[0.18] bg-[linear-gradient(180deg,rgba(255,255,255,0.16)_0%,rgba(255,255,255,0.05)_100%)] text-[#e6e9f7] shadow-[0_2px_8px_rgba(0,0,0,0.35)] hover:brightness-[1.15]";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`relative inline-flex h-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border px-4 text-[12px] font-semibold whitespace-nowrap outline-none transition-[filter,transform] duration-150 select-none active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d121c] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${skin} ${className}`}
    >
      {/* The gloss: light pooling across the upper half, cut off flat at the middle. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-full bg-[linear-gradient(180deg,rgba(255,255,255,0.32)_0%,rgba(255,255,255,0.02)_100%)] opacity-90"
      />
      {/* The edge: a hairline ring just inside the border, brighter at the top. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-white/10 ring-inset"
      />
      <span className="relative">{children}</span>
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
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#04060c]/85 p-4"
      onClick={onClose}
    >
      <div className="w-full max-w-[420px]" onClick={(event) => event.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
