import { CircleCheck, FlaskConical, Info } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Illustration } from "@/components/illustration";
import { type IllustrationImage, ILLUSTRATIONS } from "@/components/illustrations";
import { Skeleton } from "@/components/ui/skeleton";
import { formatFcfa } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ModuleTab } from "./module-tab";
import { type ProjectModule, useAvailableModules, useLaunchRequirements } from "./modules";
import { LANGUAGE_LABELS, PROJECT_STATUS_LABELS } from "./project";
import { useCurrentProject } from "./project-context";
import { moduleIcon, modulePath } from "./project-frame";
import { describeMissing, missingForLaunch } from "./readiness";

function MetaItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-caption text-muted-foreground">{label}</span>
      <span className="text-body">{children}</span>
    </div>
  );
}

const MODULE_ILLUSTRATIONS: Record<string, IllustrationImage> = {
  ebook: ILLUSTRATIONS.ebook,
  visuals: ILLUSTRATIONS.visuals,
  videos: ILLUSTRATIONS.videos,
  texts: ILLUSTRATIONS.copy,
  competition: ILLUSTRATIONS.competition,
};

/** One module of the overview, as a card: its picture, title row, then its summary and launch button. */
function ModulePanel({ module }: { module: ProjectModule }) {
  const Icon = moduleIcon(module.id) ?? FlaskConical;
  const path = modulePath(module.id);
  const image = MODULE_ILLUSTRATIONS[module.id];
  return (
    <section className={cn("flex min-w-0 flex-col rounded-card border bg-card shadow-card", image ? "p-2" : "p-3")}>
      {image && (
        <Illustration
          image={image}
          sizes="(min-width: 1280px) 45vw, (min-width: 768px) 70vw, 100vw"
          className="aspect-[21/9] w-full rounded-xl"
        />
      )}
      <div className={cn("flex flex-col gap-3", image && "px-2.5 pt-3.5 pb-2.5")}>
        <header className="flex h-7 items-center gap-2">
          {!image && <Icon className="size-4 text-muted-foreground" aria-hidden />}
          <h2 className="text-lead font-semibold">{module.tabLabel}</h2>
          {path && (
            <Button size="sm" className="ml-1" asChild>
              <Link to={path}>Ouvrir</Link>
            </Button>
          )}
        </header>
        <ModuleTab module={module} />
      </div>
    </section>
  );
}

export function ProjectPage() {
  const project = useCurrentProject();
  const { modules, loading } = useAvailableModules();
  const missing = missingForLaunch(project, useLaunchRequirements());
  const ready = missing.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex w-full items-center gap-2.5 rounded-lg border bg-muted/50 px-4 py-2.5">
        {ready
          ? <CircleCheck className="size-4 shrink-0 text-success" aria-hidden />
          : <Info className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
        <p className="flex-1 text-body text-muted-foreground">
          {ready ? "Ce projet est prêt à être lancé." : describeMissing(missing)}
        </p>
        {!ready && (
          <Button size="sm" asChild>
            <Link to="modifier">Compléter</Link>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
        <MetaItem label="Promesse">
          {project.promise ?? <span className="text-muted-foreground">À définir</span>}
        </MetaItem>
        <MetaItem label="Prix envisagé">
          <span className="tabular-nums">
            {project.planned_price_fcfa !== null
              ? formatFcfa(project.planned_price_fcfa)
              : <span className="text-muted-foreground">À définir</span>}
          </span>
        </MetaItem>
        <MetaItem label="Langue">{LANGUAGE_LABELS[project.language]}</MetaItem>
        <MetaItem label="Statut">{PROJECT_STATUS_LABELS[project.status]}</MetaItem>
      </div>

      {loading && <Skeleton className="h-40 w-full rounded-card" />}
      {!loading && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {modules.map((m) => <ModulePanel key={m.id} module={m} />)}
        </div>
      )}
    </div>
  );
}
