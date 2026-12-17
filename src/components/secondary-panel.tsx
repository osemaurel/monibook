import { createContext, type ReactNode, useContext } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/** Where a section's own panel goes on large screens: between the rail and the page, on the frame. */
export const SecondaryPanelSlot = createContext<HTMLElement | null>(null);

/** A white panel beside the page (232 px for a project, 280 px for the project list). Hidden on phones. */
export function SecondaryPanel({ children, label, width = "w-[232px]" }: { children: ReactNode; label: string; width?: string }) {
  const slot = useContext(SecondaryPanelSlot);
  if (!slot) return null;
  return createPortal(
    <aside
      aria-label={label}
      className={cn("mr-2 flex shrink-0 flex-col overflow-y-auto rounded-card border bg-background shadow-affordance-bordered", width)}
    >
      {children}
    </aside>,
    slot,
  );
}
