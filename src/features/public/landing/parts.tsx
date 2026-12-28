import { Check, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { MARK_BLADES, MARK_V } from "@/components/brand-mark";
import { cn } from "@/lib/utils";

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

/** Round black check used in the comparison table. */
export function CheckBadge() {
  return (
    <span className="ic" style={{ width: 20, height: 20, borderRadius: 50, background: "#181229", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "#fff" }}>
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
