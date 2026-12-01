import { ChevronLeft, Compass, FolderPlus, Info, Megaphone, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { PageHeaderBar } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AdCard } from "@/features/market/ad-card";
import { isDemoSource, useCurrentAdSource } from "@/features/market/ads";
import { inMarket, marketName } from "@/features/market/markets";
import { formatFcfaRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Niche, useCreateProjectFromNiche, useNiche, useNicheAds } from "./api";
import { SOURCE_LABELS } from "./score";

function MetaItem({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="text-body">{value}</dd>
    </div>
  );
}

function Panel({ icon: Icon, title, children, aside }: { icon: typeof Compass; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-card border bg-card p-3">
      <header className="flex min-h-7 items-center gap-2">
        <Icon className="size-4 text-muted-foreground" aria-hidden />
        <h2 className="text-body text-muted-foreground">{title}</h2>
        {aside && <span className="ml-auto">{aside}</span>}
      </header>
      {children}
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
        <span className="grid size-11 shrink-0 place-items-center rounded-lg border bg-card">
          <Compass className="size-5 text-muted-foreground" aria-hidden />
        </span>
        <span className="grid min-w-0">
          <h1 className="truncate text-lead font-semibold">{n.name}</h1>
          <span className="truncate text-caption text-muted-foreground">{marketName(n.market)}</span>
        </span>
      </PageHeaderBar>

      <div className="flex flex-col gap-5 px-4 pt-2 pb-6 md:px-6">
        {(n.demo || n.score === null) && (
          <div className="flex items-center gap-2.5 rounded-lg border bg-muted/50 px-4 py-2.5">
            <Info className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <p className="text-body text-muted-foreground">
              {n.score === null
                ? "À analyser : cette niche n'a pas encore été mesurée. Son score apparaîtra, avec ses raisons, après la prochaine collecte."
                : "Démonstration : ce score est calculé sur des données d'exemple, pas sur un vrai marché."}
            </p>
          </div>
        )}

        {n.description && <p className="max-w-3xl text-body">{n.description}</p>}

        <dl className="grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-4">
          <MetaItem label="Public visé" value={n.audience} />
          <MetaItem label="Angle" value={n.angle} />
          <MetaItem label="Promesse" value={n.promise} />
          <MetaItem label="Prix constaté" value={formatFcfaRange(n.priceMin, n.priceMax)} />
        </dl>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Panel icon={TrendingUp} title="Pourquoi ce score">
            <div className="flex items-end gap-3">
              <span className="text-stat font-semibold tabular-nums">{n.score === null ? "—" : n.score}</span>
              <span className="pb-1 text-caption text-muted-foreground">/100</span>
            </div>
            <ul className="flex flex-col gap-2">
              {n.reasons.map((r) => (
                <li key={r.source} className="flex flex-col gap-1 rounded-lg border p-3">
                  <span className="flex items-center justify-between gap-2 text-body">
                    <span className="font-medium">{SOURCE_LABELS[r.source]}</span>
                    <span className={cn("text-caption tabular-nums", r.points === null && "text-muted-foreground")}>
                      {r.points === null ? "À analyser" : `${r.points}/50`}
                    </span>
                  </span>
                  <span className="text-caption text-muted-foreground">{r.text}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel icon={Megaphone} title="Mots-clés suivis">
            <div className="flex flex-wrap gap-1.5">
              {n.keywords.map((k) => (
                <span key={k} className="inline-flex h-6 items-center rounded-full border bg-card px-2.5 text-caption">{k}</span>
              ))}
            </div>
            <p className="text-caption text-muted-foreground">
              Les publicités et les tendances sont mesurées sur ces mots-clés, {inMarket(n.market)}.
            </p>
          </Panel>
        </div>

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
