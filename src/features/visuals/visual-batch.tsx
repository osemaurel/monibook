import { CalendarDays, Download, Frame, Palette } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Chip } from "@/components/creation-kit";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fileSlug } from "@/features/ebook/export-text";
import { JobProgress } from "@/features/jobs/job-progress";
import { isActive } from "@/features/jobs/jobs-cache";
import { LiveJobProgress } from "@/features/jobs/live-job";
import { formatDateTime } from "@/lib/format";
import { downloadStoredFile, useSignedUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { VisualAsset, VisualBatch } from "./api";
import { VISUAL_CONCEPTS, VISUAL_FORMATS, VISUAL_STYLES } from "./config";

/** One visual: the image in a grey frame, its concept, a full-resolution download. */
function VisualCard({ visual, headline }: { visual: VisualAsset; headline: string }) {
  const url = useSignedUrl(visual.path);
  const [downloading, setDownloading] = useState(false);
  const extension = visual.path.split(".").pop() ?? "png";
  const filename = `${fileSlug(headline)}-${visual.format === "square" ? "carre" : "vertical"}-${visual.variation}.${extension}`;

  async function download() {
    setDownloading(true);
    try {
      await downloadStoredFile(visual.path, filename);
    } catch {
      toast.error("Le téléchargement n'a pas pu démarrer. Vérifiez votre connexion et réessayez.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <figure className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card shadow-card p-2">
      <div className="rounded-lg bg-muted/60 p-2">
        <div className={cn("overflow-hidden rounded-md bg-muted shadow-raised", VISUAL_FORMATS[visual.format].aspect)}>
          {url.data
            ? <img src={url.data} alt={VISUAL_CONCEPTS[visual.concept]} loading="lazy" className="size-full object-cover" />
            : <Skeleton className="size-full" />}
        </div>
      </div>
      <div className="flex items-center gap-2 px-1 pb-0.5">
        <figcaption className="min-w-0 flex-1 truncate text-caption font-medium">{VISUAL_CONCEPTS[visual.concept]}</figcaption>
        <Button
          type="button"
          variant="secondary"
          size="icon-sm"
          onClick={download}
          disabled={downloading}
          aria-label={`Télécharger le visuel ${visual.variation} en haute résolution`}
          title="Télécharger en haute résolution"
        >
          <Download />
        </Button>
      </div>
    </figure>
  );
}

/** One batch: live progress while it runs, then its four visuals with full-resolution download. */
export function VisualBatchCard({ batch }: { batch: VisualBatch }) {
  const { job, input, visuals } = batch;
  const format = VISUAL_FORMATS[input.format];
  return (
    <article className="flex flex-col gap-3 rounded-card border bg-card shadow-card p-3">
      <header className="flex min-w-0 flex-wrap items-center gap-1.5">
        <Chip><Frame className="size-3.5 text-muted-foreground" aria-hidden /> {format.label} · {format.ratio}</Chip>
        <Chip><Palette className="size-3.5 text-muted-foreground" aria-hidden /> {VISUAL_STYLES[input.style].label}</Chip>
        <Chip className="text-muted-foreground">
          <CalendarDays className="size-3.5" aria-hidden /> {formatDateTime(job.created_at)}
        </Chip>
        <span className="ml-auto min-w-0 truncate text-body font-medium">{input.headline}</span>
      </header>
      {isActive(job) && <LiveJobProgress job={job} />}
      {job.status === "failed" && <JobProgress job={job} />}
      {job.status === "done" && (
        <div className={cn("grid gap-3", input.format === "square" ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2 sm:grid-cols-4")}>
          {visuals.map((visual) => <VisualCard key={visual.id} visual={visual} headline={input.headline} />)}
        </div>
      )}
    </article>
  );
}
