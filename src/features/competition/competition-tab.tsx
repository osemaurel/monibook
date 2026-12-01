import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isActive } from "@/features/jobs/jobs-cache";
import { LiveJobProgress } from "@/features/jobs/live-job";
import { useProjectJobs } from "@/features/jobs/use-jobs";
import type { ProjectModule } from "@/features/projects/modules";
import { useCurrentProject } from "@/features/projects/project-context";
import { formatDateTime } from "@/lib/format";
import { useAnalyses } from "./api";
import { ANALYSIS_JOB_KIND } from "./config";

/** Content of the project's Competition tab: analyses in progress, latest reports, entry to the screen. */
export function CompetitionTab({ module }: { module: ProjectModule }) {
  const project = useCurrentProject();
  const analyses = useAnalyses(project.id);
  const jobs = useProjectJobs(project.id);
  if (analyses.isPending) return <Skeleton className="h-32 w-full" />;

  const list = analyses.data ?? [];
  const active = (jobs.data ?? []).filter((job) => job.kind === ANALYSIS_JOB_KIND && isActive(job));

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-lg bg-muted p-3 text-body">
        <p className="font-medium">{list.length > 0 ? "Ce module produit :" : "Ce module produira :"}</p>
        <p className="text-muted-foreground">{module.produces}</p>
      </div>
      {active.map((job) => <LiveJobProgress key={job.id} job={job} href="concurrence" />)}
      {list.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">
            {list.length} {list.length > 1 ? "analyses enregistrées" : "analyse enregistrée"}
          </h3>
          <ul className="flex flex-col gap-1 text-sm">
            {list.slice(0, 3).map((analysis) => (
              <li key={analysis.id} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{analysis.advertiser ?? "Capture déposée"}</span>
                <span className="shrink-0 text-muted-foreground">{formatDateTime(analysis.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Button className="self-start" asChild>
        <Link to="concurrence">{list.length > 0 ? "Voir et analyser des publicités" : "Analyser une publicité"}</Link>
      </Button>
    </div>
  );
}
