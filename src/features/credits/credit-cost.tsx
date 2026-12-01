import { Coins, Wallet } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCredits } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CreditCheck } from "./use-credits";

/** Shown next to every paid action, before the user confirms it: the cost, then the balance it leaves. */
export function CreditCost({ check, className }: { check: CreditCheck; className?: string }) {
  if (check.loading) return <Skeleton className={cn("h-8 w-full rounded-lg", className)} />;
  if (check.cost === undefined) return null;

  return (
    <div
      className={cn(
        "flex min-h-8 w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border/60 bg-card p-1 text-caption",
        !check.affordable && "border-destructive/40 bg-destructive/5",
        className,
      )}
    >
      <span className="flex items-center gap-1.5 px-1.5">
        <Coins className="size-3.5 text-muted-foreground" aria-hidden />
        <span className="text-muted-foreground">Coût</span>
        <span className="text-body font-semibold tabular-nums">{formatCredits(check.cost)}</span>
      </span>
      <span className="w-px self-stretch bg-border/60" />
      <span className="flex items-center gap-1.5 px-1.5">
        <Wallet className="size-3.5 text-muted-foreground" aria-hidden />
        {check.affordable
          ? (
            <>
              <span className="text-muted-foreground">Solde après</span>
              <span className="font-medium tabular-nums">{formatCredits(check.available - check.cost)}</span>
            </>
          )
          : <span className="text-destructive">Solde insuffisant ({formatCredits(check.available)} disponibles)</span>}
      </span>
    </div>
  );
}
