import { useId } from "react";
import { cn } from "@/lib/utils";

/** The Monibook mark: a white M on the blue gradient tile. */
export function BrandMark({ className }: { className?: string }) {
  // One gradient per mark: a mark hidden by the layout must not take the others' fill with it.
  const gradient = `monibook-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-9 shrink-0", className)}>
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1c7cff" />
          <stop offset="1" stopColor="#104cd9" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gradient})`} />
      <path d="M16 46V18h6.5L32 33l9.5-15H48v28h-6.5V30.5L32 45 22.5 30.5V46z" fill="#fff" />
    </svg>
  );
}

/** Mark and name, as shown in headers. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 font-semibold tracking-tight", className)}>
      <BrandMark className="size-7" />
      Monibook
    </span>
  );
}
