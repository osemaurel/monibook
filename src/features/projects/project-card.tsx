import { CalendarDays, Coins, Languages, Layers } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatFcfa } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLaunchRequirements } from "./modules";
import { PROJECT_STATUS_LABELS, type Project } from "./project";
import { ProjectCover } from "./project-cover";
import { describeMissing, missingForLaunch } from "./readiness";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 min-w-0 flex-none items-center gap-1 overflow-hidden rounded-lg border bg-card px-2 text-caption whitespace-nowrap", className)}>
      {children}
    </span>
  );
}

function Kpi({ icon: Icon, label, value }: { icon: typeof Coins; label: string; value: string }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm px-1.5 py-0.5">
      <span className="sr-only">{label}</span>
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="truncate text-body font-semibold">{value}</span>
    </span>
  );
}

/** A project as a card: chips, key figures, cover preview, identity. */
export function ProjectCard({ project }: { project: Project }) {
  const missing = missingForLaunch(project, useLaunchRequirements());
  const done = Object.values(project.done_jobs_by_kind).reduce((sum, n) => sum + n, 0);

  return (
    <Link
      to={`/projets/${project.id}`}
      className="group/card relative flex w-full flex-col gap-2 rounded-card border bg-card shadow-card p-3 text-left shadow-affordance-bordered transition-[box-shadow,border-color] duration-150 hover:border-foreground/35 hover:shadow-affordance-bordered-hover"
    >
      <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
        <Chip>
          <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden />
          <span className="text-muted-foreground">{dateFormat.format(new Date(project.created_at))}</span>
        </Chip>
        <Chip>{PROJECT_STATUS_LABELS[project.status]}</Chip>
        <Chip><Languages className="size-3.5 text-muted-foreground" aria-hidden />{project.language.toUpperCase()}</Chip>
        {project.niche && <Chip className="flex-[0_1_auto]"><span className="truncate">{project.niche}</span></Chip>}
      </div>
      <div className="flex min-h-7 w-full items-center gap-2 rounded-lg border border-border/60 p-1">
        <Kpi icon={Layers} label="Créations" value={String(done)} />
        <span className="w-px shrink-0 self-stretch bg-border/60" />
        <Kpi
          icon={Coins}
          label="Prix envisagé"
          value={project.planned_price_fcfa !== null ? formatFcfa(project.planned_price_fcfa) : "—"}
        />
      </div>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-muted p-3">
        <ProjectCover path={project.cover_path} className="h-full w-auto rounded-md shadow-raised" />
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <ProjectCover path={project.cover_path} className="w-7 shrink-0 rounded-lg" />
        <span className="grid min-w-0 gap-0.5">
          <span className="truncate text-body font-medium">{project.name}</span>
          <span className={cn("truncate text-caption", missing.length === 0 ? "text-success" : "text-muted-foreground")}>
            {project.active_jobs > 0
              ? `${project.active_jobs} ${project.active_jobs > 1 ? "générations" : "génération"} en cours`
              : describeMissing(missing)}
          </span>
        </span>
      </div>
    </Link>
  );
}
