import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { fileSlug } from "@/features/ebook/export-text";
import { JobProgress, stepText } from "@/features/jobs/job-progress";
import { isActive, type JobView } from "@/features/jobs/jobs-cache";
import { useJob } from "@/features/jobs/use-job";
import { formatDateTime } from "@/lib/format";
import { downloadStoredFile, useSignedUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { VisualAsset, VisualBatch } from "./api";
import { VARIATIONS_PER_BATCH, VISUAL_CONCEPTS, VISUAL_FORMATS, VISUAL_STYLES, type VisualFormat } from "./config";

/** One visual: the picture, its concept, a full-resolution download. */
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
    <figure className="flex min-w-0 flex-col gap-1.5">
      <div className={cn("overflow-hidden rounded-xl border bg-muted", VISUAL_FORMATS[visual.format].aspect)}>
        {url.data
          ? <img src={url.data} alt={VISUAL_CONCEPTS[visual.concept]} loading="lazy" className="size-full object-cover" />
          : <Skeleton className="size-full rounded-none" />}
      </div>
      <div className="flex items-center gap-1">
        <figcaption className="min-w-0 flex-1 truncate text-caption text-muted-foreground">{VISUAL_CONCEPTS[visual.concept]}</figcaption>
        <Button
          type="button"
          variant="ghost"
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

/** A batch on its way: the progress, the current step, and the four places its visuals will take. */
function BatchInProgress({ job, format }: { job: JobView; format: VisualFormat }) {
  const live = useJob(job.id);
  const current = live.data ?? job;
  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <div className="flex max-w-xl items-center gap-3">
        <Progress value={current.progress} aria-label="Progression" />
        <span className="w-11 shrink-0 text-right text-caption font-semibold tabular-nums">{current.progress} %</span>
      </div>
      <p className="text-caption text-muted-foreground">
        {stepText(current)} · Vous pouvez fermer cette page, vos visuels seront enregistrés.
      </p>
      <div className={cn("grid grid-cols-4 gap-2 pt-1", format === "square" ? "max-w-md" : "max-w-xs")}>
        {Array.from({ length: VARIATIONS_PER_BATCH }, (_, i) => (
          <Skeleton key={i} className={cn("rounded-lg", VISUAL_FORMATS[format].aspect)} />
        ))}
      </div>
    </div>
  );
}

/** One batch: what it was made with, its progress while it runs, then its four visuals. */
export function VisualBatchCard({ batch }: { batch: VisualBatch }) {
  const { job, input, visuals } = batch;
  const format = VISUAL_FORMATS[input.format];
  return (
    <article className="flex flex-col gap-2 border-t pt-4 first-of-type:border-t-0 first-of-type:pt-0">
      <p className="text-caption text-muted-foreground">
        {format.label} {format.ratio} · {VISUAL_STYLES[input.style].label} · {formatDateTime(job.created_at)}
      </p>
      {isActive(job) && <BatchInProgress job={job} format={input.format} />}
      {job.status === "failed" && <JobProgress job={job} />}
      {job.status === "done" && (
        <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-4", input.format === "square" ? "max-w-4xl" : "max-w-3xl")}>
          {visuals.map((visual) => <VisualCard key={visual.id} visual={visual} headline={input.headline} />)}
        </div>
      )}
    </article>
  );
}
