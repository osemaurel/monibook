import { ExternalLink, Layers, Play, Radio } from "lucide-react";
import type { ReactNode } from "react";
import { formatDate } from "@/lib/format";
import { useSignedUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { type Ad, deliveryStatus, isDemoSource, MEDIA_LABELS, PLATFORM_LABELS, previewCreative } from "./ads";

function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 min-w-0 flex-none items-center gap-1 overflow-hidden rounded-lg border bg-card px-2 text-caption whitespace-nowrap", className)}>
      {children}
    </span>
  );
}

function Creative({ ad }: { ad: Ad }) {
  const creative = previewCreative(ad.creatives);
  const url = useSignedUrl(creative?.path, "ad-creatives");
  return (
    <div className="relative aspect-square w-full overflow-hidden bg-muted">
      {url.data
        ? <img src={url.data} alt={`Créative de ${ad.advertiser}`} loading="lazy" className="size-full object-cover" />
        : (
          <span className="flex size-full items-center justify-center p-3 text-center text-caption text-muted-foreground">
            {creative ? "…" : MEDIA_LABELS[ad.media] ?? "Publicité"}
          </span>
        )}
      {ad.media === "video" && (
        <span className="absolute inset-0 grid place-items-center" aria-hidden>
          <span className="grid size-10 place-items-center rounded-full bg-white/90 text-foreground shadow-raised">
            <Play className="size-4 fill-current" />
          </span>
        </span>
      )}
    </div>
  );
}

/** The copied video, when it was small enough to be kept. */
function VideoLink({ path }: { path: string }) {
  const url = useSignedUrl(path, "ad-creatives");
  if (!url.data) return null;
  return (
    <a href={url.data} target="_blank" rel="noopener noreferrer" className="text-caption text-muted-foreground hover:text-foreground">
      Voir la vidéo
    </a>
  );
}

/**
 * One collected ad, as a library card: delivery chips, key figures, the ad as it appears in the feed,
 * then the advertiser. Delivery is what we observed: duration from first to last day, never guessed.
 */
export function AdCard({ ad, action }: { ad: Ad; action?: ReactNode }) {
  const video = ad.creatives.find((c) => c.kind === "video");
  const platforms = ad.platforms.map((p) => PLATFORM_LABELS[p] ?? p);
  const active = !ad.stopped && !!ad.lastSeenActiveAt;
  return (
    <article className="flex w-full min-w-0 flex-col gap-2 rounded-card border bg-card shadow-card p-3 shadow-affordance-bordered">
      <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
        <Chip>
          <span className={cn("size-1.5 rounded-full", active ? "bg-success" : "bg-muted-foreground/50")} aria-hidden />
          {ad.durationDays !== null && <span className="font-medium">{ad.durationDays} j</span>}
          {ad.startedOn && (
            <span className="text-muted-foreground">
              · {formatDate(ad.startedOn)}{ad.lastShownOn && ` → ${formatDate(ad.lastShownOn)}`}
            </span>
          )}
        </Chip>
        {isDemoSource(ad.source) && <Chip className="text-muted-foreground">Démonstration</Chip>}
      </div>
      <div className="flex min-h-7 w-full items-center gap-2 rounded-lg border border-border/60 p-1 text-caption">
        <span className="flex min-w-0 flex-1 items-center gap-1.5 px-1.5">
          <Radio className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{platforms.length > 0 ? platforms.join(", ") : MEDIA_LABELS[ad.media] ?? "—"}</span>
        </span>
        <span className="w-px shrink-0 self-stretch bg-border/60" />
        <span className="flex shrink-0 items-center gap-1.5 px-1.5">
          <Layers className="size-3.5 text-muted-foreground" aria-hidden />
          <span className="font-semibold tabular-nums">{ad.variants ?? 1}</span>
        </span>
      </div>
      <div className="rounded-lg bg-muted p-3">
        <div className="overflow-hidden rounded-lg border bg-background shadow-raised">
          <div className="flex items-center gap-2 px-2.5 pt-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-micro font-semibold">
              {ad.advertiser.slice(0, 1).toUpperCase()}
            </span>
            <span className="grid min-w-0">
              <span className="truncate text-caption font-semibold">{ad.advertiser}</span>
              <span className="text-micro text-muted-foreground">Sponsorisé</span>
            </span>
          </div>
          {ad.text && <p className="line-clamp-3 px-2.5 py-2 text-caption">{ad.text}</p>}
          <Creative ad={ad} />
          {(ad.title || ad.ctaText) && (
            <div className="flex items-center gap-2 bg-muted/50 px-2.5 py-2">
              <span className="min-w-0 flex-1 truncate text-caption font-semibold">{ad.title}</span>
              {ad.ctaText && (
                <span className="shrink-0 rounded-md bg-secondary px-2 py-1 text-micro font-semibold">{ad.ctaText}</span>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="grid min-w-0">
          <span className="truncate text-body font-medium">{ad.advertiser}</span>
          <span className="truncate text-caption text-muted-foreground">{deliveryStatus(ad)}</span>
        </span>
        {ad.sourceUrl && (
          <a
            href={ad.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Voir la publicité"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-background shadow-affordance-raised hover:bg-secondary"
          >
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </div>
      {(video || action) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {video && <VideoLink path={video.path} />}
          {action}
        </div>
      )}
    </article>
  );
}
