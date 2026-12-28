import { Check, ChevronDown, X } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface FilterOption<T extends string> {
  value: T | null;
  label: string;
}

/**
 * The main filter of a list, as a row of pills: the chosen one is black. On phones the row scrolls
 * sideways instead of wrapping.
 */
export function FilterPills<T extends string>({ label, value, options, onChange, className }: {
  label: string;
  value: T | null;
  options: FilterOption<T>[];
  onChange: (value: T | null) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]", className)}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value ?? "all"}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center rounded-full border px-3.5 text-body whitespace-nowrap transition-colors",
              selected
                ? "border-foreground bg-foreground text-background"
                : "bg-card hover:bg-muted",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** A secondary filter in a small menu: « Type : SaaS ». */
export function FilterMenu<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T | null;
  options: FilterOption<T>[];
  onChange: (value: T | null) => void;
}) {
  const current = options.find((o) => o.value === value);
  const active = value !== null && value !== options[0]?.value;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className={cn(
          "inline-flex h-8 shrink-0 items-center gap-1 rounded-full border bg-card px-3 text-body whitespace-nowrap outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
          active && "border-foreground",
        )}
      >
        <span className="text-muted-foreground">{label} :</span>
        <span className="font-medium">{current?.label ?? options[0]?.label}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className="z-50 min-w-48 rounded-xl border bg-popover p-1 shadow-raised">
          <DropdownMenu.RadioGroup value={value ?? ""} onValueChange={(v) => onChange((v || null) as T | null)}>
            {options.map((option) => (
              <DropdownMenu.RadioItem
                key={option.value ?? "all"}
                value={option.value ?? ""}
                className="flex h-8 cursor-default items-center gap-2 rounded-md px-2 text-body outline-none data-highlighted:bg-ghost-hover"
              >
                <span className="grid size-4 place-items-center">
                  <DropdownMenu.ItemIndicator><Check className="size-4" /></DropdownMenu.ItemIndicator>
                </span>
                {option.label}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** A filter that came from elsewhere (a niche, an advertiser), removable in one click. */
export function FilterChip({ children, onRemove, removeLabel }: { children: ReactNode; onRemove: () => void; removeLabel: string }) {
  return (
    <span className="inline-flex h-8 max-w-full shrink-0 items-center gap-1 rounded-full border border-foreground bg-card pr-1 pl-3 text-body">
      <span className="truncate">{children}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        className="grid size-6 shrink-0 place-items-center rounded-full hover:bg-muted"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </span>
  );
}
