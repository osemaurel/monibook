import { ExternalLink, Play } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { useSignedUrl } from "@/lib/storage";
import { type Ad, deliveryPeriod, deliveryStatus, isDemoSource, MEDIA_LABELS, PLATFORM_LABELS, previewCreative } from "./ads";

function CreativeThumbnail({ ad }: { ad: Ad }) {
  const creative = previewCreative(ad.creatives);
  const url = useSignedUrl(creative?.path, "ad-creatives");
  return (
    <div className="relative size-20 shrink-0 overflow-hidden rounded-md border bg-muted">
      {url.data
        ? <img src={url.data} alt={`Créative de ${ad.advertiser}`} loading="lazy" className="size-full object-cover" />
        : (
          <span className="flex size-full items-center justify-center p-1 text-center text-xs text-muted-foreground">
            {creative ? "…" : MEDIA_LABELS[ad.media] ?? "Publicité"}
          </span>
        )}
      {ad.media === "video" && (
        <span className="absolute right-1 bottom-1 rounded-full bg-black/60 p-1 text-white" aria-hidden>
          <Play className="size-3" />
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
    <a href={url.data} target="_blank" rel="noopener noreferrer" className="text-xs underline underline-offset-4">
      Voir la vidéo
    </a>
  );
}

/** One collected ad: advertiser, delivery as we know it, creative and text. */
export function AdCard({ ad, action }: { ad: Ad; action?: ReactNode }) {
  const video = ad.creatives.find((c) => c.kind === "video");
  const platforms = ad.platforms.map((p) => PLATFORM_LABELS[p] ?? p).join(", ");
  return (
    <article className="flex gap-3 rounded-lg border p-3">
      <CreativeThumbnail ad={ad} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="min-w-0 truncate text-sm font-medium">{ad.advertiser}</p>
          {isDemoSource(ad.source) && <Badge variant="secondary">Démonstration</Badge>}
        </div>
        <p className="text-xs">{deliveryPeriod(ad)}</p>
        <p className="text-xs text-muted-foreground">
          {deliveryStatus(ad)}
          {platforms && ` · ${platforms}`}
          {ad.variants !== null && ad.variants > 1 && ` · ${ad.variants} variantes`}
        </p>
        {(ad.title || ad.text) && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{[ad.title, ad.text].filter(Boolean).join(" — ")}</p>
        )}
        {(ad.sourceUrl || video || action) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
            {ad.sourceUrl && (
              <a
                href={ad.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs underline underline-offset-4"
              >
                Voir la publicité <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
            {video && <VideoLink path={video.path} />}
            {action}
          </div>
        )}
      </div>
    </article>
  );
}
