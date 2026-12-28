import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Niche, ScoreReason } from "./api";

export const SOURCE_LABELS: Record<ScoreReason["source"], string> = {
  advertisers: "Annonceurs actifs",
  durable: "Publicités qui durent",
  momentum: "Nouvelles publicités",
  trends: "Recherches",
  ads: "Publicités du marché",
};

export type ScoreTone = "success" | "warning" | "destructive";

export const TONE_DOT: Record<ScoreTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
};

/** How a score reads at a glance; the reasons below it say why. */
export function scoreLevel(score: number): { label: string; tone: ScoreTone } {
  if (score >= 75) return { label: "Fort potentiel", tone: "success" };
  if (score >= 55) return { label: "Bon potentiel", tone: "success" };
  if (score >= 35) return { label: "Potentiel moyen", tone: "warning" };
  return { label: "Potentiel faible", tone: "destructive" };
}

/** The score, or « À analyser » while a source is missing: never a guessed number. */
export function ScoreBadge({ niche, className }: { niche: Pick<Niche, "score" | "demo">; className?: string }) {
  if (niche.score === null) return <Badge variant="outline" className={className}>À analyser</Badge>;
  return (
    <span className={cn("flex flex-col items-end gap-1", className)}>
      <Badge className="tabular-nums">Score {niche.score}/100</Badge>
      {niche.demo && <Badge variant="secondary">Démonstration</Badge>}
    </span>
  );
}

/** Each reason brings an equal share of the 100 points. */
export function pointsMax(reasons: ScoreReason[]): number {
  return reasons.length > 0 ? Math.round(100 / reasons.length) : 100;
}

/** Every score comes with what each source measured. */
export function ScoreReasons({ niche, compact = false }: { niche: Pick<Niche, "reasons" | "score">; compact?: boolean }) {
  if (niche.reasons.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        À analyser : cette niche n'a pas encore été mesurée. Son score apparaîtra, avec ses raisons, après la
        prochaine collecte.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {niche.reasons.map((reason) => (
        <li key={reason.source} className="flex flex-col gap-0.5 text-sm">
          <span className="flex items-baseline justify-between gap-2">
            <span className="font-medium">{SOURCE_LABELS[reason.source]}</span>
            <span className={cn("shrink-0 text-xs tabular-nums", reason.points === null && "text-muted-foreground")}>
              {reason.points === null
                ? niche.score === null ? "à analyser" : "hors score"
                : `${reason.points}/${pointsMax(niche.reasons)}`}
            </span>
          </span>
          <span className={cn("text-muted-foreground", compact && "line-clamp-2")}>{reason.text}</span>
        </li>
      ))}
    </ul>
  );
}
