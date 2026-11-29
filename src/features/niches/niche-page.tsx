import { ArrowLeft, FolderPlus } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AdCard } from "@/features/market/ad-card";
import { isDemoSource, useCurrentAdSource } from "@/features/market/ads";
import { inMarket, marketName } from "@/features/market/markets";
import { formatFcfaRange } from "@/lib/format";
import { type Niche, useCreateProjectFromNiche, useNiche, useNicheAds } from "./api";
import { ScoreBadge, ScoreReasons } from "./score";

function Detail({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}

function CreateProjectButton({ niche }: { niche: Niche }) {
  const create = useCreateProjectFromNiche();
  const navigate = useNavigate();
  return (
    <Button
      size="lg"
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
      <FolderPlus /> {create.isPending ? "Création…" : "Créer un projet"}
    </Button>
  );
}

function NicheAds({ niche }: { niche: Niche }) {
  const source = useCurrentAdSource();
  const ads = useNicheAds(niche, source.isPending ? undefined : source.data ?? null);
  if (source.isPending || ads.isPending) return <Skeleton className="h-32 w-full" />;
  if (ads.isError) return <p className="text-sm text-destructive">Les publicités n'ont pas pu être chargées.</p>;
  if (ads.data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Aucune publicité collectée pour l'instant sur les mots-clés de cette niche {inMarket(niche.market)}.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {isDemoSource(source.data) && (
        <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
          Démonstration : ces publicités servent d'exemple et ne proviennent pas d'un vrai marché.
        </p>
      )}
      {ads.data.map((ad) => <AdCard key={ad.id} ad={ad} />)}
    </div>
  );
}

export function NichePage() {
  const { nicheId } = useParams();
  const niche = useNiche(nicheId);

  if (niche.isPending) return <Skeleton className="h-64 w-full" />;
  if (niche.isError) return <p className="text-sm text-destructive">Cette niche n'a pas pu être chargée.</p>;
  if (!niche.data) {
    return (
      <div className="flex flex-col gap-2">
        <p>Cette niche est introuvable.</p>
        <Link to="/niches" className="text-sm underline underline-offset-4">Retour aux niches</Link>
      </div>
    );
  }
  const n = niche.data;

  return (
    <div className="flex flex-col gap-5">
      <Link to="/niches" className="flex items-center gap-1 text-sm text-muted-foreground">
        <ArrowLeft className="size-4" /> Niches
      </Link>

      <header className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="text-lg font-semibold">{n.name}</h1>
            <p className="text-sm text-muted-foreground">{marketName(n.market)}</p>
          </div>
          <ScoreBadge niche={n} className="shrink-0" />
        </div>
        {n.description && <p className="text-sm">{n.description}</p>}
        <dl className="grid gap-3 sm:grid-cols-2">
          <Detail label="Public visé" value={n.audience} />
          <Detail label="Angle" value={n.angle} />
          <Detail label="Promesse" value={n.promise} />
          <Detail label="Prix constaté" value={formatFcfaRange(n.priceMin, n.priceMax)} />
          <Detail label="Mots-clés suivis" value={n.keywords.join(", ")} />
        </dl>
        <CreateProjectButton niche={n} />
      </header>

      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="font-medium">Pourquoi ce score</h2>
        {n.demo && n.score !== null && (
          <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
            Démonstration : ce score est calculé sur des données d'exemple, pas sur un vrai marché.
          </p>
        )}
        <ScoreReasons niche={n} />
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-medium">Les publicités qui durent le plus</h2>
          <p className="text-xs text-muted-foreground">
            Durée comptée de la première à la dernière diffusion connue. Une publicité qui dure laisse supposer
            qu'elle est rentable : c'est une hypothèse, pas une mesure.
          </p>
        </div>
        <NicheAds niche={n} />
      </section>
    </div>
  );
}
