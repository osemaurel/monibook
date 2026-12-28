import { ChevronLeft, ExternalLink } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ANALYSIS_JOB_KIND } from "@/features/competition/config";
import { CreditCost } from "@/features/credits/credit-cost";
import { useCreditCheck } from "@/features/credits/use-credits";
import { useCreateJob } from "@/features/jobs/use-jobs";
import {
  AD_KINDS,
  type Ad,
  deliveryPeriod,
  deliveryStatus,
  isDemoSource,
  PLATFORM_LABELS,
  PRODUCT_TYPES,
} from "@/features/market/ads";
import { MARKET_GROUPS } from "@/features/market/markets";
import { useProjects } from "@/features/projects/use-projects";
import { formatCredits, formatFcfa } from "@/lib/format";
import { useSignedUrl } from "@/lib/storage";
import { AdPicture } from "./ad-tile";
import { useNicheName, useWatchAd } from "./api";

/** The video when it was copied, otherwise the picture. */
function AdMedia({ ad }: { ad: Ad }) {
  const video = ad.creatives.find((c) => c.kind === "video");
  const poster = ad.creatives.find((c) => c.kind === "video_preview" || c.kind === "image");
  const videoUrl = useSignedUrl(video?.path, "ad-creatives");
  const posterUrl = useSignedUrl(poster?.path, "ad-creatives");
  if (video && videoUrl.data) {
    return (
      <video
        src={videoUrl.data}
        poster={posterUrl.data}
        controls
        playsInline
        preload="none"
        className="aspect-square w-full rounded-xl border bg-black object-contain"
      />
    );
  }
  return <AdPicture ad={ad} sizes="(min-width: 768px) 420px, 100vw" className="aspect-square w-full" />;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  );
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Analyses the ad for one of the creator's projects: the report is saved in that project. */
function AnalyseAd({ ad }: { ad: Ad }) {
  const projects = useProjects();
  const check = useCreditCheck(ANALYSIS_JOB_KIND);
  const createJob = useCreateJob();
  const navigate = useNavigate();
  const [projectId, setProjectId] = useState<string>("");
  const chosen = projectId || projects.data?.[0]?.id || "";

  if (projects.isPending) return <Skeleton className="h-24 w-full rounded-xl" />;
  if (!projects.data?.length) {
    return (
      <p className="text-body text-muted-foreground">
        Pour analyser cette publicité, <Link to="/projets/nouveau" className="font-medium text-foreground underline underline-offset-4">créez d'abord un projet</Link> : le rapport y sera enregistré.
      </p>
    );
  }

  async function launch() {
    try {
      await createJob.mutateAsync({ kind: ANALYSIS_JOB_KIND, projectId: chosen, input: { source: "stored", ad_id: ad.id } });
      toast.success("Analyse lancée. Le rapport sera enregistré dans le projet.");
      navigate(`/projets/${chosen}/concurrence`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Le lancement n'a pas abouti.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="analysis-project" className="text-body font-medium">Projet du rapport</label>
        <Select value={chosen} onValueChange={setProjectId}>
          <SelectTrigger id="analysis-project" className="w-full sm:max-w-80">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {projects.data.map((project) => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <CreditCost check={check} className="w-auto border-0 bg-transparent p-0" />
      <Button className="w-full sm:w-auto sm:self-start" disabled={createJob.isPending || !check.affordable || !chosen} onClick={launch}>
        {createJob.isPending
          ? "Lancement…"
          : `Analyser cette publicité${check.cost !== undefined ? ` · ${formatCredits(check.cost)}` : ""}`}
      </Button>
    </div>
  );
}

export function AdPage() {
  const { adId } = useParams();
  const ad = useWatchAd(adId);
  const nicheName = useNicheName(ad.data?.nicheId ?? null);

  const back = (
    <Button variant="ghost" size="sm" className="-ml-2 self-start" asChild>
      <Link to="/veille"><ChevronLeft data-icon="inline-start" /> Veille</Link>
    </Button>
  );

  if (ad.isPending) return <div className="flex flex-col gap-4">{back}<Skeleton className="h-96 w-full rounded-card" /></div>;
  if (ad.isError) return <div className="flex flex-col gap-4">{back}<p className="text-body text-destructive">Cette publicité n'a pas pu être chargée.</p></div>;
  if (!ad.data) return <div className="flex flex-col gap-4">{back}<p className="text-body">Cette publicité est introuvable.</p></div>;
  const a = ad.data;
  const type = [a.productType ? PRODUCT_TYPES[a.productType] : null, a.kind ? AD_KINDS[a.kind] : null].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-col gap-4">
      {back}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,420px)_minmax(0,1fr)] md:items-start">
        <AdMedia ad={a} />

        <div className="flex min-w-0 flex-col gap-5">
          <header className="flex flex-col gap-1">
            <h1 className="text-stat leading-tight font-semibold">{a.advertiser}</h1>
            <p className="text-body text-muted-foreground">
              {[a.market ? MARKET_GROUPS[a.market] : null, deliveryStatus(a)].filter(Boolean).join(" · ")}
              {isDemoSource(a.source) && " · Démonstration"}
            </p>
          </header>

          <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2 text-body">
            <Fact label="Diffusion">{deliveryPeriod(a)}</Fact>
            {type && <Fact label="Type">{type}</Fact>}
            {a.priceFcfa !== null && <Fact label="Prix affiché">{formatFcfa(a.priceFcfa)}</Fact>}
            {a.variants !== null && a.variants > 1 && <Fact label="Variantes">{a.variants} versions de cette publicité</Fact>}
            {a.platforms.length > 0 && <Fact label="Diffusée sur">{a.platforms.map((p) => PLATFORM_LABELS[p] ?? p).join(", ")}</Fact>}
            {a.nicheId && nicheName.data && (
              <Fact label="Niche">
                <Link to={`/niches/${a.nicheId}`} className="font-medium underline underline-offset-4">{nicheName.data}</Link>
              </Fact>
            )}
          </dl>

          {(a.text || a.title || a.ctaText) && (
            <section className="flex flex-col gap-2 border-t pt-4">
              <h2 className="text-body font-semibold">Texte de la publicité</h2>
              {a.text && <p className="text-body whitespace-pre-line">{a.text}</p>}
              {(a.title || a.ctaText) && (
                <p className="text-body text-muted-foreground">
                  {[a.title, a.ctaText && `Bouton « ${a.ctaText} »`].filter(Boolean).join(" · ")}
                </p>
              )}
            </section>
          )}

          {(a.landingUrl || a.sourceUrl) && (
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-body">
              {a.landingUrl && (
                <a href={a.landingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline">
                  Page de vente · {domainOf(a.landingUrl)} <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
              {a.sourceUrl && (
                <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Voir dans la bibliothèque publicitaire <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </div>
          )}

          <section className="flex flex-col gap-3 rounded-card border bg-card p-4 shadow-card">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-body font-semibold">Analyser cette publicité</h2>
              <p className="text-body text-muted-foreground">Produit, public, angle, promesse, forces et faiblesses, comparés à votre projet.</p>
            </div>
            <AnalyseAd ad={a} />
          </section>

          {a.advertiserRef && (
            <Button variant="secondary" className="self-start" asChild>
              <Link to={`/veille?annonceur=${encodeURIComponent(a.advertiserRef)}`}>Autres publicités de cet annonceur</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
