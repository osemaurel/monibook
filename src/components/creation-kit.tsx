import { Check, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Building blocks of the creation screens (ebook, visuals, videos, texts), drawn from the reference:
 * titled panels, selectable option cards, chips, ranking medals and a sticky action bar.
 */

/** Title and purpose of a screen, with its main action on the right. */
export function PageIntro({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="text-stat font-semibold">{title}</h1>
        {description && <p className="max-w-2xl text-body text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </header>
  );
}

/** A titled panel. */
export function Panel({ icon: Icon, title, aside, children, className }: {
  icon?: LucideIcon;
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-3 rounded-card border bg-card p-3", className)}>
      {(title || aside) && (
        <div className="flex min-h-7 items-center gap-2">
          {Icon && <Icon className="size-4 text-muted-foreground" aria-hidden />}
          {title && <h3 className="text-body text-muted-foreground">{title}</h3>}
          {aside && <div className="ml-auto flex items-center gap-2">{aside}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

/** A choice among options, as a selectable card: icon, name, description, check mark when chosen. */
export function OptionCard({ name, value, checked, disabled, onChange, title, description, icon: Icon, leading, extra }: {
  name: string;
  value: string;
  checked: boolean;
  disabled?: boolean;
  onChange(value: string): void;
  title: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  /** Shown instead of an icon, e.g. a rank medal or colour swatches. */
  leading?: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <label
      className={cn(
        "group relative flex cursor-pointer gap-3 rounded-xl border bg-card p-3 pr-9 transition-[border-color,box-shadow] hover:border-foreground/35",
        "has-[:checked]:border-brand has-[:checked]:ring-1 has-[:checked]:ring-brand has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50",
        "has-[:disabled]:cursor-default has-[:disabled]:opacity-60 has-[:disabled]:hover:border-border",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
        className="sr-only"
      />
      {leading}
      {Icon && (
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground transition-colors group-has-[:checked]:bg-brand-tint group-has-[:checked]:text-brand-ink">
          <Icon className="size-4" aria-hidden />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-semibold">{title}</span>
        {description && <span className="text-caption text-muted-foreground">{description}</span>}
        {extra}
      </span>
      <span
        className="absolute top-3 right-3 grid size-4 place-items-center rounded-full border bg-background text-white transition-colors group-has-[:checked]:border-brand group-has-[:checked]:bg-brand"
        aria-hidden
      >
        <Check className="size-2.5 opacity-0 group-has-[:checked]:opacity-100" strokeWidth={3} />
      </span>
    </label>
  );
}

/** A small bordered label: date, format, style, count. */
export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 min-w-0 flex-none items-center gap-1 overflow-hidden rounded-lg border bg-card px-2 text-caption whitespace-nowrap",
        className,
      )}
    >
      {children}
    </span>
  );
}

const MEDALS = [
  "bg-[#f5b02a] text-[#3a2600]",
  "bg-[#d7dde6] text-[#222831]",
  "bg-[#e08b3a] text-[#2e1500]",
];

/** Rank of a proposal, as the reference's ranking medals. */
export function Medal({ rank, className }: { rank: number; className?: string }) {
  return (
    <span
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full text-micro font-bold ring-1 ring-black/10",
        MEDALS[rank - 1] ?? "bg-[#2b3038] text-white",
        className,
      )}
    >
      {rank}
    </span>
  );
}

/** The actions of a long form, kept at the bottom of the screen (above the phone's navigation bar). */
export function StickyActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-[calc(52px+env(safe-area-inset-bottom))] z-10 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:bottom-0 md:-mx-6 md:px-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** An empty area that says what will appear there. */
export function EmptyArea({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "flex min-h-[140px] items-center justify-center rounded-card bg-muted p-4 text-center text-caption text-muted-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** A whole screen that cannot be shown (missing, closed, failed): icon, message and the way back. */
export function StatusScreen({ icon: Icon, title, children, action, className }: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-[320px] flex-col items-center justify-center gap-3 px-4 text-center", className)}>
      <span className="grid size-10 place-items-center rounded-full border bg-card text-muted-foreground shadow-control">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-lead font-semibold">{title}</p>
        {children && <p className="text-body text-muted-foreground">{children}</p>}
      </div>
      {action}
    </div>
  );
}
