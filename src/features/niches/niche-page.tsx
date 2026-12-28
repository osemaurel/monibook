import { ChevronDown, ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PRODUCT_TYPES } from "@/features/market/ads";
import { inMarket, MARKET_GROUPS } from "@/features/market/markets";
import { useModuleSwitches } from "@/features/settings/public-settings";
import { formatDate, formatFcfaRange, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Niche, type ScoreReason, useCreateProjectFromNiche, useNiche } from "./api";
import { pointsMax, scoreLevel, SOURCE_LABELS, TONE_DOT } from "./score";

/** One indicator: the figure, what it counts, and the points it brings to the score when it counts. */
function Indicator({ label, value, caption, points, max, scored = false, valueClass }: {
  label: string;
  value: ReactNode;
  caption: string;
  points?: number | null;
  max?: number;
  /** The niche has a score: an indicator without points was left out of it rather than waiting. */
  scored?: boolean;
  valueClass?: string;
}) {
  const counted = points !== null && points !== undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1 border-t pt-3">
      <span className="text-caption text-muted-foreground">{label}</span>
      <span className={cn("text-title leading-tight font-semibold tabular-nums", valueClass)}>{value}</span>
      <span className="text-caption text-muted-foreground">{caption}</span>
      {max !== undefined && (counted || !scored) && (
        <span className="mt-1 flex items-center gap-2" title={`Points apportés au score, sur ${max}`}>
          <span className="h-1 w-full max-w-28 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className="block h-full rounded-full bg-brand-solid" style={{ width: `${Math.min(1, (points ?? 0) / max) * 100}%` }} />
          </span>
          <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
            {counted ? `${points}/${max}` : "à analyser"}
          </span>
        </span>
      )}
      {max !== undefined && !counted && scored && (
        <span className="mt-1 text-caption text-muted-foreground">Hors score</span>
      )}
    </div>
  );
}

function CreateProjectButton({ niche }: { niche: Niche }) {
  const create = useCreateProjectFromNiche();
  const navigate = useNavigate();
  return (
    <Button
      disabled={create.isPending}
      onClick={() =>
        create.mutate(niche, {
          onSuccess: (projectId) => {
            toast.success("Projet créé à partir de la niche. Complétez-le quand vous voulez.");
            navigate(`/projets/${projectId}`);
          },
          onError: () => toast.error("Le projet n'a pas pu être créé. Vérifiez votre connexion et réessayez."),
        })}
    >
      {create.isPending ? "Création…" : "Créer un projet"}
    </Button>
  );
}

/** The score and every indicator that explains it, in one box. */
function NicheMeasures({ niche }: { niche: Niche }) {
  const w = niche.watch;
  const trends = niche.signals?.trends;
  const change = trends?.status === "ok" ? trends.changePct : null;
  const reason = (source: ScoreReason["source"]) => niche.reasons.find((r) => r.source === source);
  const max = pointsMax(niche.reasons);
  const scored = niche.score !== null;
  const level = niche.score === null ? null : scoreLevel(niche.score);
  const price = formatFcfaRange(w?.priceMin ?? niche.priceMin, w?.priceMax ?? niche.priceMax);

  return (
    <section className="flex flex-col gap-5 rounded-card border bg-card p-4 shadow-card sm:p-5" aria-label="Mesures de la niche">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <span className="flex items-end gap-1">
          <span className="text-[44px] leading-none font-semibold tracking-tight tabular-nums">{niche.score ?? "—"}</span>
          <span className="pb-1 text-body text-muted-foreground">/100</span>
        </span>
        <span className="flex flex-col pb-1">
          {level
            ? (
              <span className="flex items-center gap-1.5 text-body font-semibold">
                <span className={cn("size-2 rounded-full", TONE_DOT[level.tone])} aria-hidden /> {level.label}
              </span>
            )
            : <span className="text-body font-semibold text-muted-foreground">À analyser</span>}
          <span className="text-caption text-muted-foreground">
            {w
              ? `Mesuré sur ${formatInteger(w.ads)} publicités de ${formatInteger(w.advertisers)} annonceurs${w.measuredAt ? `, le ${formatDate(w.measuredAt)}` : ""}.`
              : "Le score apparaîtra après la prochaine collecte."}
            {niche.demo && " Démonstration : données d'exemple."}
          </span>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-4 lg:grid-cols-3">
        <Indicator
          label="Annonceurs actifs"
          value={w ? formatInteger(w.advertisers) : "—"}
          caption="vendent dans cette niche"
          points={reason("advertisers")?.points}
          max={max}
          scored={scored}
        />
        <Indicator
          label="Publicités qui durent"
          value={w ? formatInteger(w.durableAds) : "—"}
          caption={`actives depuis ${w?.days ?? 30} jours ou plus`}
          points={reason("durable")?.points}
          max={max}
          scored={scored}
        />
        <Indicator
          label="Nouvelles publicités"
          value={w ? formatInteger(w.newAds) : "—"}
          caption="apparues ces 30 derniers jours"
          points={reason("momentum")?.points}
          max={max}
          scored={scored}
        />
        <Indicator
          label="Recherches"
          value={change === null ? "—" : `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)} %`}
          valueClass={change === null ? "text-muted-foreground" : change >= 10 ? "text-success" : change <= -10 ? "text-destructive" : undefined}
          caption={trends?.status === "insufficient" ? `trop peu de recherches ${inMarket(niche.market)}` : `d'intérêt sur 12 mois ${inMarket(niche.market)}`}
          points={reason("trends")?.points}
          max={max}
          scored={scored}
        />
        <Indicator label="Prix constatés" value={price ?? "—"} caption="affichés dans les publicités" />
        <Indicator
          label="Produits vendus"
          value={w && w.productTypes.length > 0 ? PRODUCT_TYPES[w.productTypes[0].type] : "—"}
          caption={w && w.productTypes.length > 0
            ? w.productTypes.slice(0, 3).map((p) => `${PRODUCT_TYPES[p.type]} ${p.share} %`).join(" · ")
            : "pas encore mesurés"}
        />
      </div>

      {niche.reasons.length > 0 && (
        <details className="group border-t pt-3">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-body font-medium [&::-webkit-details-marker]:hidden">
            Comment ce score est calculé
            <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="mt-3 flex flex-col gap-2">
            {niche.reasons.map((r) => (
              <li key={r.source} className="text-body">
                <span className="font-medium">{SOURCE_LABELS[r.source]} · </span>
                <span className="text-muted-foreground">{r.text}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export function NichePage() {
  const { nicheId } = useParams();
  const niche = useNiche(nicheId);
  const switches = useModuleSwitches();

  const back = (
    <Button variant="ghost" size="sm" className="-ml-2 self-start" asChild>
      <Link to="/niches"><ChevronLeft data-icon="inline-start" /> Niches</Link>
    </Button>
  );

  if (niche.isPending) return <div className="flex flex-col gap-4">{back}<Skeleton className="h-80 w-full rounded-card" /></div>;
  if (niche.isError) return <div className="flex flex-col gap-4">{back}<p className="text-body text-destructive">Cette niche n'a pas pu être chargée.</p></div>;
  if (!niche.data) return <div className="flex flex-col gap-4">{back}<p className="text-body">Cette niche est introuvable.</p></div>;
  const n = niche.data;

  return (
    <div className="flex flex-col gap-5">
      {back}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-stat leading-tight font-semibold">{n.name}</h1>
          <p className="text-body text-muted-foreground">
            {[n.marketGroup ? MARKET_GROUPS[n.marketGroup] : null, n.audience].filter(Boolean).join(" · ")}
          </p>
        </div>
        <CreateProjectButton niche={n} />
      </header>

      {n.description && <p className="max-w-3xl text-body">{n.description}</p>}

      <NicheMeasures niche={n} />

      {switches.competition && n.watch && n.watch.ads > 0 && (
        <Button variant="secondary" className="self-start" asChild>
          <Link to={`/veille?niche=${n.id}`}>
            Voir les publicités de cette niche
          </Link>
        </Button>
      )}
    </div>
  );
}
