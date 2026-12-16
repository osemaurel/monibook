import { Check, type LucideIcon } from "lucide-react";
import { Children, type CSSProperties, type ReactNode, useCallback, useEffect, useRef } from "react";
import { MARK_BLADES, MARK_V } from "@/components/brand-mark";
import { cn } from "@/lib/utils";
import { reducedMotion, useWidthChange } from "./motion";

/** Absolute position on a 1440 (desktop) or 390 (phone) stage. */
export function ab(left: number, top: number, width?: number, height?: number, extra?: CSSProperties): CSSProperties {
  return { left, top, width, height, ...extra };
}

/** A title whose letters unblur one line after the other (each line shares one delay, in ms). */
export function Letters({ lines, className, delays }: { lines: string[]; className: string; delays: number[] }) {
  return (
    <>
      <span className="sr-only">{lines.join(" ")}</span>
      <span className={cn(className, "letters")} aria-hidden>
        {lines.map((line, i) => (
          <span key={i} className="ln" data-l={delays[i] ?? 0}>
            {line.split(" ").map((word, j, words) => (
              <span key={j}>
                <span className="w">
                  {[...word].map((char, k) => <span key={k} className="ch">{char}</span>)}
                </span>
                {j < words.length - 1 ? " " : null}
              </span>
            ))}
          </span>
        ))}
      </span>
    </>
  );
}

/** An endless row moving left at a constant speed (px/s); one loop is one copy of the items. */
export function Marquee({ speed, className, children, ...rest }: {
  speed: number;
  className: string;
  children: ReactNode;
} & Record<`data-${string}`, string | number>) {
  const track = useRef<HTMLDivElement>(null);
  const running = useRef<Animation | null>(null);

  const start = useCallback(() => {
    running.current?.cancel();
    running.current = null;
    const el = track.current;
    if (!el || !el.offsetParent || reducedMotion() || !("animate" in el)) return;
    const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0;
    const period = (el.scrollWidth + gap) / 3;
    running.current = el.animate(
      [{ transform: "translateX(0px)" }, { transform: `translateX(${-period}px)` }],
      { duration: (period / speed) * 1000, iterations: Infinity, easing: "linear" },
    );
  }, [speed]);

  // Restart only when the items change in number, not on every render of the page.
  const count = Children.count(children);
  useEffect(() => {
    start();
    return () => running.current?.cancel();
  }, [start, count]);
  useWidthChange(start);

  return (
    <div className={cn("mq", className)} aria-hidden {...rest}>
      <div className="mq-track" ref={track}>{children}{children}{children}</div>
    </div>
  );
}

/** A word shown like a logo in the moving rows. */
export function Wordmark({ icon: Icon, label, look, color }: {
  icon?: LucideIcon;
  label: string;
  look?: "serif" | "caps" | "light";
  color: string;
}) {
  return (
    <div className={cn("wm", look)} style={{ color }}>
      {Icon && <Icon size={look === "caps" ? 22 : 26} strokeWidth={1.9} aria-hidden />}
      <span>{label}</span>
    </div>
  );
}

/** The Monibook mark alone (blades and V), for drawings. */
export function MarkGlyph({ size, className }: { size: number; className?: string }) {
  return (
    <svg viewBox="8 8 48 48" width={size} height={size} className={className} aria-hidden>
      <path d={MARK_BLADES} fill="#fff" />
      <path d={MARK_V} fill="#0A6EFF" />
    </svg>
  );
}

/** The mark on its night tile, sized for the header and the footer. */
export function MarkTile({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className="mk-tile">
      <rect width="64" height="64" rx="15" fill="#030828" />
      <g transform="translate(32 32) scale(0.74) translate(-32 -32)">
        <path d={MARK_BLADES} fill="#fff" />
        <path d={MARK_V} fill="#0A6EFF" />
      </g>
    </svg>
  );
}

/** Round gradient check used in the comparison table. */
export function CheckBadge() {
  return (
    <span className="ic" style={{ width: 20, height: 20, borderRadius: 50, background: "linear-gradient(135deg,#A391EC,#6C5FD8)", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "#fff" }}>
      <Check size={12} strokeWidth={3} aria-hidden />
    </span>
  );
}

/** A round picture made of a gradient and an icon (stands where a photo would be). */
export function IconDisc({ icon: Icon, tone, size, iconSize, className, style }: {
  icon: LucideIcon;
  tone: "ink" | "lav" | "org" | "pink" | "blue" | "kha";
  size: number;
  iconSize?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span className={cn("hpic", `g-${tone}`, className)} style={{ ...style, width: size, height: size }}>
      <Icon size={iconSize ?? Math.round(size * 0.46)} strokeWidth={1.8} aria-hidden />
    </span>
  );
}
