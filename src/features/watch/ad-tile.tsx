import { Play } from "lucide-react";
import { Link } from "react-router";
import { type Ad, MEDIA_LABELS, PRODUCT_TYPES, previewCreative } from "@/features/market/ads";
import { formatDate } from "@/lib/format";
import { useSignedUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";

const RECENTLY_SEEN_MS = 7 * 86_400_000;

/** The picture of an ad on its own: the text of the ad never sits on it. */
export function AdPicture({ ad, className, sizes }: { ad: Ad; className?: string; sizes?: string }) {
  const creative = previewCreative(ad.creatives);
  const url = useSignedUrl(creative?.path, "ad-creatives");
  return (
    <div className={cn("relative overflow-hidden rounded-xl border bg-muted", className)}>
      {url.data
        ? <img src={url.data} alt="" sizes={sizes} loading="lazy" decoding="async" className="size-full object-cover" />
        : (
          <span className="flex size-full items-center justify-center p-3 text-center text-caption text-muted-foreground">
            {creative ? "" : MEDIA_LABELS[ad.media] ?? "Publicité"}
          </span>
        )}
      {ad.media === "video" && (
        <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-black/60 text-white" aria-hidden>
          <Play className="size-3 fill-current" />
        </span>
      )}
    </div>
  );
}

/** Seen running in the last days: the only « active » the watch claims. */
export function seenRecently(ad: Pick<Ad, "stopped" | "lastSeenActiveAt">): boolean {
  return !ad.stopped && !!ad.lastSeenActiveAt && Date.now() - Date.parse(ad.lastSeenActiveAt) < RECENTLY_SEEN_MS;
}

/** One ad of the watch: its picture, then who runs it and for how long. */
export function AdTile({ ad }: { ad: Ad }) {
  const recent = seenRecently(ad);
  const details = [
    ad.durationDays !== null ? `${ad.durationDays} j de diffusion` : null,
    ad.productType ? PRODUCT_TYPES[ad.productType] : null,
  ].filter(Boolean).join(" · ");
  return (
    <Link to={`/veille/${ad.id}`} className="group flex min-w-0 flex-col gap-2 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <AdPicture
        ad={ad}
        sizes="(min-width: 1280px) 20vw, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
        className="aspect-square transition-shadow group-hover:shadow-raised"
      />
      <span className="grid min-w-0 gap-0.5 px-0.5">
        <span className="truncate text-body font-medium">{ad.advertiser}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-caption text-muted-foreground">
          {recent && (
            <span
              className="size-1.5 shrink-0 rounded-full bg-success"
              title={`Vue active le ${formatDate(ad.lastSeenActiveAt!)}`}
              aria-label={`Vue active le ${formatDate(ad.lastSeenActiveAt!)}`}
            />
          )}
          <span className="truncate">{details || "Durée inconnue"}</span>
        </span>
      </span>
    </Link>
  );
}
