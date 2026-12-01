import { cn } from "@/lib/utils";

/** The two leaning blades of the M, then the blue V between them (64 × 64 drawing, centred). */
export const MARK_BLADES = "M8 51.16L14.19 22.04L24.37 17.44L17.85 48.1ZM38.98 49.63L45.83 17.44L56 12.84L49.16 45.03Z";
export const MARK_V = "M26.28 17.44L34.33 17.44L34.77 18.97L35.86 17.44L43.91 17.44L30.21 40.43Z";

/** The Monibook mark on its night tile; a faint edge keeps the tile visible on the dark rail. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-9 shrink-0", className)}>
      <rect width="64" height="64" rx="15" fill="#030828" />
      <rect x="0.5" y="0.5" width="63" height="63" rx="14.5" fill="none" stroke="#fff" strokeOpacity="0.12" />
      <g transform="translate(32 32) scale(0.74) translate(-32 -32)">
        <path d={MARK_BLADES} fill="#fff" />
        <path d={MARK_V} fill="#0A6EFF" />
      </g>
    </svg>
  );
}

/** Mark and name, as shown in headers. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 font-bold tracking-[-0.025em]", className)}>
      <BrandMark className="size-7" />
      Monibook
    </span>
  );
}
