import {
  ChevronLeft,
  Clapperboard,
  FileText,
  Folder,
  ImageIcon,
  LayoutList,
  type LucideIcon,
  Pencil,
  PenLine,
  Radar,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link, NavLink } from "react-router";
import { PageHeaderBar } from "@/components/app-shell";
import { SecondaryPanel } from "@/components/secondary-panel";
import { Button } from "@/components/ui/button";
import { ANALYSIS_JOB_KIND } from "@/features/competition/config";
import { COPY_JOB_KINDS, COPY_TYPES } from "@/features/copy/config";
import { useCreditCosts } from "@/features/credits/use-credits";
import { WRITE_KINDS } from "@/features/ebook/config";
import { type ModuleKey, useModuleSwitches } from "@/features/settings/public-settings";
import { MOTION_JOB_KIND, VIDEO_JOB_KINDS } from "@/features/videos/config";
import { VISUALS_JOB_KIND } from "@/features/visuals/config";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS_LABELS, type Project } from "./project";
import { ProjectCover } from "./project-cover";

interface Entry {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  count?: number;
}

type ModulePage = Entry & {
  id: string;
  /** Kind whose price makes the module available. */
  jobKind: string;
  /** Kinds counted as this module's creations. */
  countKinds: string[];
  settingKey: ModuleKey;
  group: "create" | "analyse";
};

/**
 * Module screens reachable from the project panel, in the order of the panel. Same availability rule as
 * the modules of the overview (price set, not switched off), kept here without the module screens
 * themselves so the frame stays in the first, light download.
 */
const MODULE_PAGES: ModulePage[] = [
  {
    id: "ebook",
    to: "ebook",
    label: "Ebook",
    icon: FileText,
    jobKind: "ebook_titles",
    countKinds: WRITE_KINDS,
    settingKey: "ebook",
    group: "create",
  },
  {
    id: "visuals",
    to: "visuels",
    label: "Visuels",
    icon: ImageIcon,
    jobKind: VISUALS_JOB_KIND,
    countKinds: [VISUALS_JOB_KIND],
    settingKey: "visuals",
    group: "create",
  },
  {
    id: "videos",
    to: "videos",
    label: "Vidéos",
    icon: Clapperboard,
    jobKind: MOTION_JOB_KIND,
    countKinds: VIDEO_JOB_KINDS,
    settingKey: "videos",
    group: "create",
  },
  {
    id: "texts",
    to: "textes",
    label: "Textes",
    icon: PenLine,
    jobKind: COPY_TYPES[0].kind,
    countKinds: COPY_JOB_KINDS,
    settingKey: "copy",
    group: "create",
  },
  {
    id: "competition",
    to: "concurrence",
    label: "Concurrence",
    icon: Radar,
    jobKind: ANALYSIS_JOB_KIND,
    countKinds: [ANALYSIS_JOB_KIND],
    settingKey: "competition",
    group: "analyse",
  },
];

export function moduleIcon(moduleId: string): LucideIcon | undefined {
  return MODULE_PAGES.find((page) => page.id === moduleId)?.icon;
}

export function modulePath(moduleId: string): string | undefined {
  return MODULE_PAGES.find((page) => page.id === moduleId)?.to;
}

function useModulePages(project: Project): ModulePage[] {
  const costs = useCreditCosts();
  const switches = useModuleSwitches();
  return MODULE_PAGES
    .filter((page) => costs.data?.[page.jobKind] !== undefined && switches[page.settingKey])
    .map((page) => ({
      ...page,
      count: page.countKinds.reduce((sum, kind) => sum + (project.done_jobs_by_kind[kind] ?? 0), 0),
    }));
}

function PanelLink({ entry, base }: { entry: Entry; base: string }) {
  const Icon = entry.icon;
  return (
    <NavLink
      to={entry.to ? `${base}/${entry.to}` : base}
      end={entry.end}
      className={({ isActive }) =>
        cn(
          "flex h-8 items-center gap-2.5 rounded-lg px-2 text-body transition-colors",
          isActive ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground hover:bg-ghost-hover hover:text-foreground",
        )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="flex-1 truncate">{entry.label}</span>
      {entry.count !== undefined && entry.count > 0 && (
        <span className="text-caption font-normal text-muted-foreground tabular-nums">{entry.count}</span>
      )}
    </NavLink>
  );
}

/** Section tabs on phones: icons, the active one with its name. */
function TabLink({ entry, base }: { entry: Entry; base: string }) {
  const Icon = entry.icon;
  return (
    <NavLink
      to={entry.to ? `${base}/${entry.to}` : base}
      end={entry.end}
      aria-label={entry.label}
      className={({ isActive }) =>
        cn(
          "flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-body transition-colors",
          isActive ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground",
        )}
    >
      {({ isActive }) => (
        <>
          <Icon className="size-4" aria-hidden />
          {isActive && entry.label}
        </>
      )}
    </NavLink>
  );
}

/**
 * Frame of every project screen, as on the reference shop page: a side panel of sections, then the
 * project's identity above the section's content. On phones, the sections become a row of icons.
 */
export function ProjectFrame({ project, children }: { project: Project; children: ReactNode }) {
  const pages = useModulePages(project);
  const base = `/projets/${project.id}`;
  const overview: Entry = { to: "", label: "Vue d'ensemble", icon: LayoutList, end: true };
  const create = pages.filter((page) => page.group === "create");
  const analyse = pages.filter((page) => page.group === "analyse");

  return (
    <>
      <SecondaryPanel label="Sections du projet">
        <div className="flex h-[60px] shrink-0 items-center px-5">
          <Link to="/projets" className="flex items-center gap-1.5 text-lead font-medium hover:text-muted-foreground">
            <ChevronLeft className="size-4" aria-hidden /> Projets
          </Link>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 px-4" aria-label="Sections du projet">
          <Link
            to={`${base}/modifier`}
            className="mb-4 flex h-8 items-center gap-2.5 rounded-lg bg-secondary px-2 text-body font-semibold transition-colors hover:bg-ghost-selected"
          >
            <Pencil className="size-4" aria-hidden /> Modifier le projet
          </Link>
          <PanelLink entry={overview} base={base} />
          {create.length > 0 && <p className="section-label mt-5 mb-1.5 px-2">Création</p>}
          {create.map((entry) => <PanelLink key={entry.to} entry={entry} base={base} />)}
          {analyse.length > 0 && <p className="section-label mt-5 mb-1.5 px-2">Analyse</p>}
          {analyse.map((entry) => <PanelLink key={entry.to} entry={entry} base={base} />)}
          <div className="my-4 h-px bg-border" />
          <Link
            to="/projets"
            className="flex h-8 items-center gap-2.5 rounded-lg px-2 text-body text-muted-foreground transition-colors hover:bg-ghost-hover hover:text-foreground"
          >
            <Folder className="size-4" aria-hidden /> Tous les projets
          </Link>
        </nav>
      </SecondaryPanel>

      <PageHeaderBar
        bordered={false}
        actions={
          <Button variant="secondary" size="icon-sm" className="md:hidden" aria-label="Modifier le projet" asChild>
            <Link to={`${base}/modifier`}><Pencil /></Link>
          </Button>
        }
      >
        <Link to="/projets" className="-ml-1 grid size-8 shrink-0 place-items-center rounded-full hover:bg-ghost-hover md:hidden" aria-label="Projets">
          <ChevronLeft className="size-4" />
        </Link>
        <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border bg-card">
          <ProjectCover path={project.cover_path} className="w-7 rounded-[3px]" />
        </span>
        <span className="grid min-w-0">
          <span className="flex min-w-0 items-center gap-1.5">
            <Link to={base} className="min-w-0 truncate text-lead font-semibold">{project.name}</Link>
            <span className="hidden h-5 shrink-0 items-center rounded-md border px-1.5 text-micro text-muted-foreground sm:inline-flex">
              {PROJECT_STATUS_LABELS[project.status]}
            </span>
          </span>
          <span className="truncate text-caption text-muted-foreground">{project.niche ?? "Niche à définir"}</span>
        </span>
      </PageHeaderBar>

      <nav className="flex gap-1 overflow-x-auto border-b px-3 py-1.5 [scrollbar-width:none] md:hidden" aria-label="Sections du projet">
        {[overview, ...create, ...analyse].map((entry) => <TabLink key={entry.to} entry={entry} base={base} />)}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col px-4 pt-4 pb-6 md:px-6">{children}</div>
    </>
  );
}
