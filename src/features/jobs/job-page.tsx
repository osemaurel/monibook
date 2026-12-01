import { useParams } from "react-router";
import { PageIntro } from "@/components/creation-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { JobOutput, JobProgress } from "./job-progress";
import { useJob } from "./use-job";

export function JobPage() {
  const { jobId } = useParams();
  const job = useJob(jobId!);

  return (
    <div className="flex flex-col gap-4">
      {job.isPending && <Skeleton className="h-32 w-full rounded-card" />}
      {job.isSuccess && !job.data && <p className="text-body text-muted-foreground">Cette génération est introuvable.</p>}
      {job.data && (
        <>
          <PageIntro title="Génération" description={`Lancée le ${formatDateTime(job.data.created_at)}.`} />
          <JobProgress job={job.data} />
          <JobOutput job={job.data} />
        </>
      )}
    </div>
  );
}
