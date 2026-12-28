import {
  ChevronDown,
  ChevronLeft,
  Coins,
  Compass,
  Crosshair,
  FolderPlus,
  Info,
  Megaphone,
  type LucideIcon,
  Quote,
  Search,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { PageHeaderBar } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AdCard } from "@/features/market/ad-card";
import { isDemoSource, useCurrentAdSource } from "@/features/market/ads";
import { inMarket, marketName } from "@/features/market/markets";
import { formatFcfaRange, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Niche, type ScoreReason, useCreateProjectFromNiche, useNiche, useNicheAds } from "./api";
import { scoreLevel, type ScoreTone, SOURCE_LABELS } from "./score";

const TONE_BAR: Record<ScoreTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
};
const TONE_PILL: Record<ScoreTone, string> = {
  success: "bg-success-background text-success",
  warning: "bg-warning-background text-warning",
  destructive: "bg-destructive/10 text-destructive",
};

function Panel({ icon: Icon, title, children, aside }: { icon: LucideIcon; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-card border bg-card shadow-card p-3">
      <header className="flex min-h-7 items-center gap-2">
        <Icon className="size-4 text-muted-foreground" aria-hidden />
        <h2 className="text-body text-muted-foreground">{title}</h2>
        {aside && <span className="ml-auto">{aside}</span>}
      </header>
      {children}
    </section>
  );
}

function Meter({ value, max, className }: { value: number; max: number; className?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
      <div className={cn("h-full rounded-full", className)} style={{ width: `${Math.max(0, Math.min(1, value / max)) * 100}%` }} />
    </div>
  );
}

/** One source of the score, as a figure: what it measured and the points it brings out of 50. */
function SourceTile({ icon: Icon, label, reason, figure, figureClass, caption, footnote }: {
  icon: LucideIcon;
  label: string;
  reason: ScoreReason | undefined;
  figure: string | null;
  figureClass?: string;
  caption: string;
  footnote?: string;
}) {
  const points = reason?.points ?? null;
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-xl border bg-card shadow-card p-3">
      <div className="flex items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
          <Icon className="size-3.5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 truncate text-body font-medium">{label}</span>
      </div>
      <div className="flex min-w-0 flex-col">
        <span className={cn("text-stat leading-tight font-semibold tabular-nums", figure === null && "text-muted-foreground", figureClass)}>
          {figure ?? "—"}
        </span>
        <span className="text-caption text-muted-foreground">{caption}</span>
      </div>
      <div className="flex items-center gap-2" title="Points apportés au score, sur 50">
        <Meter value={points ?? 0} max={50} className="bg-brand-solid" />
        <span className={cn("shrink-0 text-caption tabular-nums", points === null ? "text-muted-foreground" : "font-medium")}>
          {points === null ? "À analyser" : `${points}/50`}
        </span>
      </div>
      {footnote && <span className="text-caption text-muted-foreground">{footnote}</span>}
    </div>
  );
}

/** The score at a glance: the number, what it means, then each source as a figure. The sentences stay one click away. */
function ScoreOverview({ niche }: { niche: Niche }) {
  const level = niche.score === null ? null : scoreLevel(niche.score);
  const reason = (source: ScoreReason["source"]) => niche.reasons.find((r) => r.source === source);
  const ads = niche.signals?.ads ?? null;
  const trends = niche.signals?.trends ?? null;
  const measured = trends?.status === "ok" ? trends : null;
  const change = measured?.changePct ?? null;
  const fewSearches = trends?.status === "insufficient";

  return (
    <section className="flex flex-col gap-4 rounded-card border bg-card shadow-card p-4" aria-label="Score de la niche">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,240px)_minmax(0,1fr)] lg:items-stretch">
        <div className="flex flex-col justify-between gap-3 rounded-xl bg-muted/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-body text-muted-foreground">Score</span>
            {niche.demo && (
              <span
                className="inline-flex h-6 items-center rounded-lg border bg-card px-2 text-caption text-muted-foreground"
                title="Calculé sur des données d'exemple, pas sur un vrai marché."
              >
                Démonstration
              </span>
            )}
          </div>
          <div className="flex items-end gap-1.5">
            <span className="text-[44px] leading-none font-semibold tracking-tight tabular-nums">
              {niche.score === null ? "—" : niche.score}
            </span>
            <span className="pb-1 text-body text-muted-foreground">/100</span>
          </div>
          {level ? (
            <div className="flex flex-col gap-2">
              <span className={cn("inline-flex h-7 w-max items-center gap-1.5 rounded-lg px-2.5 text-caption font-semibold", TONE_PILL[level.tone])}>
                <span className={cn("size-1.5 rounded-full", TONE_BAR[level.tone])} aria-hidden />
                {level.label}
              </span>
              <Meter value={niche.score ?? 0} max={100} className={TONE_BAR[level.tone]} />
            </div>
          ) : (
            <p className="text-caption text-muted-foreground">
              {fewSearches
                ? "À analyser : trop peu de recherches dans ce pays pour mesurer une tendance avec ces mots-clés."
                : "À analyser : le score apparaîtra après la prochaine collecte."}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <SourceTile
            icon={Megaphone}
            label="Publicités"
            reason={reason("ads")}
            figure={ads ? formatInteger(ads.advertisers) : null}
            caption={ads ? `annonceur${ads.advertisers > 1 ? "s" : ""} en pub depuis ${ads.days} j ou plus` : "pas encore collectées"}
            footnote={ads ? `${formatInteger(ads.durableAds)} publicités durables sur ${formatInteger(ads.totalAds)}` : undefined}
          />
          <SourceTile
            icon={Search}
            label="Recherches"
            reason={reason("trends")}
            figure={change === null ? null : `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)} %`}
            figureClass={change === null ? undefined : change <= -10 ? "text-destructive" : change >= 10 ? "text-success" : undefined}
            caption={measured ? "d'intérêt sur 12 mois" : fewSearches ? "trop peu de recherches dans ce pays" : "pas encore mesurées"}
            footnote={measured ? `Niveau moyen ${measured.average}/100` : undefined}
          />
        </div>
      </div>

      {niche.reasons.length > 0 && (
        <details className="group rounded-xl border bg-card shadow-card">
          <summary className="flex h-10 cursor-pointer list-none items-center gap-2 px-3 text-body text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <Info className="size-4" aria-hidden />
            Comment ce score est calculé
            <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="flex flex-col gap-2 border-t px-3 py-3">
            {niche.reasons.map((r) => (
              <li key={r.source} className="flex flex-col gap-0.5">
                <span className="text-caption font-medium">{SOURCE_LABELS[r.source]}</span>
                <span className="text-caption text-muted-foreground">{r.text}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function ProfileItem({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-col">
        <dt className="text-caption text-muted-foreground">{label}</dt>
        <dd className="text-body font-medium">{value}</dd>
      </div>
    </div>
  );
}

/** Who it is for and what it promises, then the keywords it is measured on. */
function NicheProfile({ niche }: { niche: Niche }) {
  return (
    <section className="flex flex-col gap-4 rounded-card border bg-card shadow-card p-4" aria-label="Profil de la niche">
      {niche.description && <p className="text-body">{niche.description}</p>}
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ProfileItem icon={Users} label="Public visé" value={niche.audience} />
        <ProfileItem icon={Crosshair} label="Angle" value={niche.angle} />
        <ProfileItem icon={Quote} label="Promesse" value={niche.promise} />
        <ProfileItem icon={Coins} label="Prix constaté" value={formatFcfaRange(niche.priceMin, niche.priceMax)} />
      </dl>
      {niche.keywords.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t pt-3">
          <span className="mr-1 text-caption text-muted-foreground">Mots-clés suivis {inMarket(niche.market)}</span>
          {niche.keywords.map((k) => (
            <span key={k} className="inline-flex h-6 items-center rounded-full border bg-card px-2.5 text-caption">{k}</span>
          ))}
        </div>
      )}
    </section>
  );
}

function CreateProjectButton({ niche }: { niche: Niche }) {
  const create = useCreateProjectFromNiche();
  const navigate = useNavigate();
  return (
    <Button
      size="sm"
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
      <FolderPlus data-icon="inline-start" /> {create.isPending ? "Création…" : "Créer un projet"}
    </Button>
  );
}

function NicheAds({ niche }: { niche: Niche }) {
  const source = useCurrentAdSource();
  const ads = useNicheAds(niche, source.isPending ? undefined : source.data ?? null);
  if (source.isPending || ads.isPending) return <Skeleton className="h-64 w-full rounded-card" />;
  if (ads.isError) return <p className="text-body text-destructive">Les publicités n'ont pas pu être chargées.</p>;
  if (ads.data.length === 0) {
    return (
      <p className="flex min-h-[168px] items-center justify-center rounded-card bg-muted p-4 text-center text-caption text-muted-foreground">
        Aucune publicité collectée pour l'instant sur les mots-clés de cette niche {inMarket(niche.market)}.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {isDemoSource(source.data) && (
        <p className="rounded-lg border bg-muted/50 px-4 py-2.5 text-body text-muted-foreground">
          Démonstration : ces publicités servent d'exemple et ne proviennent pas d'un vrai marché.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ads.data.map((ad) => <AdCard key={ad.id} ad={ad} />)}
      </div>
    </div>
  );
}

export function NichePage() {
  const { nicheId } = useParams();
  const niche = useNiche(nicheId);

  if (niche.isPending) return <div className="p-6"><Skeleton className="h-64 w-full rounded-card" /></div>;
  if (niche.isError) return <p className="p-6 text-body text-destructive">Cette niche n'a pas pu être chargée.</p>;
  if (!niche.data) {
    return (
      <div className="flex flex-col gap-2 p-6">
        <p>Cette niche est introuvable.</p>
        <Link to="/niches" className="text-body underline underline-offset-4">Retour aux niches</Link>
      </div>
    );
  }
  const n = niche.data;

  return (
    <>
      <PageHeaderBar bordered={false} actions={<CreateProjectButton niche={n} />}>
        <Link to="/niches" className="-ml-1 grid size-8 shrink-0 place-items-center rounded-full hover:bg-ghost-hover" aria-label="Niches">
          <ChevronLeft className="size-4" />
        </Link>
        <span className="hidden size-11 shrink-0 place-items-center rounded-lg border bg-card sm:grid">
          <Compass className="size-5 text-muted-foreground" aria-hidden />
        </span>
        <span className="grid min-w-0">
          <h1 className="truncate text-lead font-semibold">{n.name}</h1>
          <span className="truncate text-caption text-muted-foreground">{marketName(n.market)}</span>
        </span>
      </PageHeaderBar>

      <div className="flex flex-col gap-4 px-4 pt-2 pb-6 md:px-6">
        <ScoreOverview niche={n} />
        <NicheProfile niche={n} />

        <Panel icon={Megaphone} title="Les publicités qui durent le plus">
          <p className="-mt-1 text-caption text-muted-foreground">
            Durée comptée de la première à la dernière diffusion connue. Une publicité qui dure laisse supposer
            qu'elle est rentable : c'est une hypothèse, pas une mesure.
          </p>
          <NicheAds niche={n} />
        </Panel>
      </div>
    </>
  );
}
