import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isActive } from "@/features/jobs/jobs-cache";
import { LiveJobProgress } from "@/features/jobs/live-job";
import type { ProjectModule } from "@/features/projects/modules";
import { useCurrentProject } from "@/features/projects/project-context";
import { useSignedUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { useProjectVideos, type VideoItem } from "./api";
import { formatDuration } from "./config";

function Poster({ item }: { item: VideoItem }) {
  const content = item.asset!.content;
  const url = useSignedUrl(content.poster_path);
  return (
    <div className={cn("relative overflow-hidden rounded-md border bg-muted", content.format === "16:9" ? "aspect-video" : "aspect-[9/16]")}>
      {url.data && <img src={url.data} alt={item.asset!.title ?? "Vidéo"} loading="lazy" className="size-full object-cover" />}
      {content.duration_ms
        ? (
          <span className="absolute right-1 bottom-1 rounded bg-black/70 px-1 text-[10px] text-white">
            {formatDuration(content.duration_ms)}
          </span>
        )
        : null}
    </div>
  );
}

/** Content of the project's Videos tab: videos in progress, the latest ones, and the videos screen. */
export function VideosTab({ module }: { module: ProjectModule }) {
  const project = useCurrentProject();
  const videos = useProjectVideos(project.id);
  if (videos.isPending) return <Skeleton className="h-32 w-full" />;

  const list = videos.data ?? [];
  const active = list.filter((v) => isActive(v.job));
  const ready = list.filter((v) => v.job.status === "done" && v.asset?.status === "ready");

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-lg bg-muted p-3 text-body">
        <p className="font-medium">{ready.length > 0 ? "Ce module produit :" : "Ce module produira :"}</p>
        <p className="text-muted-foreground">{module.produces}</p>
      </div>
      {active.map((item) => <LiveJobProgress key={item.job.id} job={item.job} href="videos" />)}
      {ready.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">
            {ready.length} {ready.length > 1 ? "vidéos prêtes" : "vidéo prête"}
          </h3>
          <div className="grid grid-cols-4 items-start gap-2">
            {ready.slice(0, 4).map((item) => <Poster key={item.job.id} item={item} />)}
          </div>
        </section>
      )}
      <Button className="self-start" asChild>
        <Link to="videos">{ready.length > 0 || active.length > 0 ? "Voir et créer des vidéos" : "Créer une vidéo"}</Link>
      </Button>
    </div>
  );
}
