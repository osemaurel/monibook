import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fileSlug } from "@/features/ebook/export-text";
import { JobProgress } from "@/features/jobs/job-progress";
import { isActive } from "@/features/jobs/jobs-cache";
import { LiveJobProgress } from "@/features/jobs/live-job";
import { formatDateTime } from "@/lib/format";
import { useSignedUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { downloadVideo, type VideoAsset, type VideoItem } from "./api";
import { formatDuration, VIDEO_FORMATS, type VideoFormat } from "./config";

function formatMegabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

function formatOf(asset: VideoAsset): VideoFormat {
  return asset.content.format ?? ((asset.content.width ?? 9) >= (asset.content.height ?? 16) ? "16:9" : "9:16");
}

/** A finished video: watched in place (nothing loads before play), downloaded in its original quality. */
function ReadyVideo({ item, asset }: { item: VideoItem; asset: VideoAsset & { path: string } }) {
  const format = formatOf(asset);
  const poster = useSignedUrl(asset.content.poster_path);
  const video = useSignedUrl(asset.path);
  const [downloading, setDownloading] = useState(false);
  const demo = asset.content.simulated_video || asset.content.simulated_voice;
  const kind = asset.content.type === "avatar_video" ? "Avatar" : "Motion design";

  async function download() {
    setDownloading(true);
    try {
      await downloadVideo(asset.path, `${fileSlug(asset.title ?? `video-${format === "9:16" ? "verticale" : "horizontale"}`)}.mp4`);
    } catch {
      toast.error("Le téléchargement n'a pas pu démarrer. Vérifiez votre connexion et réessayez.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <article className="flex flex-col gap-3 rounded-card border bg-card shadow-card p-3 shadow-affordance-bordered">
      <div className="rounded-lg bg-muted/60 p-3">
      <div className={cn("mx-auto w-full overflow-hidden rounded-md bg-black shadow-raised", format === "9:16" ? "max-w-52" : "")}>
        <div className={VIDEO_FORMATS[format].aspect}>
          {video.data
            ? (
              <video
                controls
                playsInline
                preload={asset.content.poster_path ? "none" : "metadata"}
                poster={poster.data}
                src={video.data}
                className="size-full"
              />
            )
            : <Skeleton className="size-full" />}
        </div>
      </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 text-body font-semibold">{asset.title}</p>
          {demo && <Badge variant="outline" className="shrink-0">Démonstration</Badge>}
        </div>
        <p className="text-xs text-muted-foreground">
          {kind} · {VIDEO_FORMATS[format].label} {format}
          {asset.content.duration_ms ? ` · ${formatDuration(asset.content.duration_ms)}` : ""}
          {asset.sizeBytes ? ` · ${formatMegabytes(asset.sizeBytes)}` : ""}
          {item.job.finished_at ? ` · ${formatDateTime(item.job.finished_at)}` : ""}
        </p>
        {demo && (
          <p className="text-xs text-muted-foreground">
            {asset.content.simulated_video
              ? "Vidéo de test : le service de production vidéo n'est pas encore activé."
              : "La voix est simulée (silencieuse) tant que le service de voix n'est pas activé."}
          </p>
        )}
      </div>
      <Button variant="secondary" onClick={download} disabled={downloading}>
        <Download data-icon="inline-start" /> {downloading ? "Préparation…" : "Télécharger en HD"}
      </Button>
    </article>
  );
}

/** One video generation: its live progress, its result, or why it failed (credits given back). */
export function VideoCard({ item }: { item: VideoItem }) {
  if (isActive(item.job)) return <LiveJobProgress job={item.job} />;
  if (item.job.status === "done" && item.asset?.status === "ready" && item.asset.path) {
    return <ReadyVideo item={item} asset={{ ...item.asset, path: item.asset.path }} />;
  }
  return <JobProgress job={item.job} />;
}
