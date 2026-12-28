import { Archive, ArrowDown, ChevronDown, Folder, FolderOpen, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { DropdownMenu } from "radix-ui";
import { PageHeaderBar } from "@/components/app-shell";
import { SecondaryPanel } from "@/components/secondary-panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES, type Project, type ProjectStatus } from "./project";
import { ProjectCard } from "./project-card";
import { useProjects } from "./use-projects";

type Scope = "all" | "active" | "launched";
type Sort = "updated" | "created" | "name";

const SCOPES: { id: Scope; label: string }[] = [
  { id: "all", label: "Tous" },
  { id: "active", label: "En cours" },
  { id: "launched", label: "Lancés" },
];

const SORTS: Record<Sort, string> = {
  updated: "Dernière modification",
  created: "Date de création",
  name: "Nom",
};

function inScope(project: Project, scope: Scope): boolean {
  if (scope === "active") return project.status === "draft" || project.status === "in_progress";
  if (scope === "launched") return project.status === "launched";
  return project.status !== "archived";
}

function creations(project: Project): number {
  return Object.values(project.done_jobs_by_kind).reduce((sum, n) => sum + n, 0);
}

/** Stacked tiles of the page title, as on the reference collections page. */
function StackIcon() {
  return (
    <span className="relative block h-14 w-16 shrink-0" aria-hidden>
      <span className="absolute top-1 left-0 h-12 w-10 -rotate-6 rounded-lg bg-foreground/20" />
      <span className="absolute top-0.5 left-1.5 h-12 w-10 -rotate-3 rounded-lg bg-foreground/45" />
      <span className="absolute top-0 left-3 grid h-12 w-10 place-items-center rounded-lg bg-foreground text-brand shadow-raised">
        <Folder className="size-4 fill-brand" />
      </span>
    </span>
  );
}

function PanelItem({ active, icon: Icon, label, count, onClick }: {
  active: boolean;
  icon: typeof Folder;
  label: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-body transition-colors",
        active ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:bg-ghost-hover hover:text-foreground",
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="flex-1 truncate text-left">{label}</span>
      {count !== undefined && <span className="text-caption text-muted-foreground tabular-nums">{count}</span>}
    </button>
  );
}

export function ProjectsPage() {
  const projects = useProjects();
  const [scope, setScope] = useState<Scope>("all");
  const [archived, setArchived] = useState(false);
  const [panelFilter, setPanelFilter] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ProjectStatus | null>(null);
  const [sort, setSort] = useState<Sort>("updated");

  const all = projects.data ?? [];
  const archivedCount = all.filter((p) => p.status === "archived").length;
  const base = archived ? all.filter((p) => p.status === "archived") : all.filter((p) => inScope(p, scope));
  const q = query.trim().toLocaleLowerCase("fr");
  const shown = base
    .filter((p) => !status || p.status === status)
    .filter((p) => !q || `${p.name} ${p.niche ?? ""}`.toLocaleLowerCase("fr").includes(q))
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name, "fr")
        : sort === "created"
        ? b.created_at.localeCompare(a.created_at)
        : b.updated_at.localeCompare(a.updated_at)
    );
  const tree = all
    .filter((p) => inScope(p, scope))
    .filter((p) => !panelFilter.trim() || p.name.toLocaleLowerCase("fr").includes(panelFilter.trim().toLocaleLowerCase("fr")));
  const title = archived ? "Projets archivés" : "Tous les projets";

  return (
    <>
      <SecondaryPanel label="Projets" width="w-[280px]">
        <div className="flex h-[60px] shrink-0 items-center gap-2 px-6 text-body font-semibold">
          <Folder className="size-4" aria-hidden /> Projets
        </div>
        <div className="flex flex-1 flex-col gap-2 px-4">
          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" aria-hidden />
            <input
              value={panelFilter}
              onChange={(event) => setPanelFilter(event.target.value)}
              placeholder="Filtrer les projets…"
              aria-label="Filtrer les projets"
              className="h-8 w-full rounded-lg border border-input bg-background pr-2.5 pl-8 text-body shadow-affordance-bordered outline-none placeholder:text-muted-foreground focus-visible:border-ring"
            />
          </label>
          <Button className="h-8 w-full justify-start gap-2 rounded-lg px-2.5 text-body" asChild>
            <Link to="/projets/nouveau"><Plus /> Nouveau projet</Link>
          </Button>
          <div className="flex flex-col gap-0.5">
            <PanelItem
              active={!archived}
              icon={FolderOpen}
              label="Tous les projets"
              count={all.filter((p) => p.status !== "archived").length}
              onClick={() => setArchived(false)}
            />
          </div>
          <div
            role="radiogroup"
            aria-label="Projets affichés"
            className="mt-2 flex h-control-md items-center gap-0.5 rounded-full bg-surface-sunken p-1"
          >
            {SCOPES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={scope === s.id}
                onClick={() => {
                  setScope(s.id);
                  setArchived(false);
                }}
                className={cn(
                  "h-full flex-1 rounded-full px-1 text-body font-medium transition-colors",
                  scope === s.id ? "bg-background text-foreground shadow-control" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          <ul className="flex flex-col gap-0.5 py-1">
            {tree.map((project) => (
              <li key={project.id}>
                <Link
                  to={`/projets/${project.id}`}
                  className="flex h-8 items-center gap-2.5 rounded-lg px-2 text-body font-medium hover:bg-ghost-hover"
                >
                  <span className="grid size-4 shrink-0 place-items-center rounded-[4px] bg-foreground text-background">
                    <Folder className="size-2.5" aria-hidden />
                  </span>
                  <span className="flex-1 truncate">{project.name}</span>
                  <span className="text-caption font-normal text-muted-foreground tabular-nums">{creations(project)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="mx-4 border-t py-3">
          <PanelItem active={archived} icon={Archive} label="Archivés" count={archivedCount} onClick={() => setArchived(true)} />
        </div>
      </SecondaryPanel>

      <PageHeaderBar>
        <span className="truncate text-body">{title}</span>
      </PageHeaderBar>

      <div className="flex flex-1 flex-col gap-4 px-4 py-6 md:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <StackIcon />
            <div>
              <h1 className="text-stat font-semibold">{title}</h1>
              <p className="text-caption text-muted-foreground">
                {shown.length} {shown.length > 1 ? "projets" : "projet"}
              </p>
            </div>
          </div>
          <label className="relative flex w-full items-center sm:w-64">
            <Search className="pointer-events-none absolute left-3 size-3.5 text-muted-foreground" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher un projet"
              aria-label="Rechercher un projet"
              className="h-control-md w-full rounded-full border border-input bg-background pr-3 pl-8 text-base shadow-affordance-bordered outline-none placeholder:text-muted-foreground focus-visible:border-ring md:text-body"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 shadow-card">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button variant="secondary" size="sm" className={cn("h-8 px-3", status && "bg-brand-solid text-brand-solid-foreground hover:bg-brand-solid-hover")}>
                <FolderOpen data-icon="inline-start" />
                {status ? PROJECT_STATUS_LABELS[status] : "Statut"}
                <ChevronDown data-icon="inline-end" />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="start" sideOffset={6} className="z-50 min-w-44 rounded-xl border bg-popover p-1 shadow-raised">
                <DropdownMenu.Item
                  onSelect={() => setStatus(null)}
                  className="flex h-8 cursor-default items-center rounded-md px-2 text-body outline-none data-highlighted:bg-ghost-hover"
                >
                  Tous les statuts
                </DropdownMenu.Item>
                {PROJECT_STATUSES.map((s) => (
                  <DropdownMenu.Item
                    key={s}
                    onSelect={() => setStatus(s)}
                    className="flex h-8 cursor-default items-center rounded-md px-2 text-body outline-none data-highlighted:bg-ghost-hover"
                  >
                    {PROJECT_STATUS_LABELS[s]}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>

        <div className="flex items-center gap-1.5 text-body">
          <span className="text-muted-foreground">Trier par :</span>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className="-mx-1.5 flex h-control-md items-center gap-1.5 rounded-md px-1.5 font-medium outline-none hover:bg-ghost-hover focus-visible:ring-2 focus-visible:ring-ring/50">
              {SORTS[sort]}
              <ArrowDown className="size-3.5" aria-hidden />
              <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="start" sideOffset={6} className="z-50 min-w-48 rounded-xl border bg-popover p-1 shadow-raised">
                {(Object.keys(SORTS) as Sort[]).map((s) => (
                  <DropdownMenu.Item
                    key={s}
                    onSelect={() => setSort(s)}
                    className="flex h-8 cursor-default items-center rounded-md px-2 text-body outline-none data-highlighted:bg-ghost-hover"
                  >
                    {SORTS[s]}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>

        {projects.isPending && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-[360px] rounded-card" />
            <Skeleton className="hidden h-[360px] rounded-card sm:block" />
          </div>
        )}
        {projects.isError && <p className="text-body text-destructive">Vos projets n'ont pas pu être chargés.</p>}
        {projects.isSuccess && shown.length === 0 && (
          <div className="flex min-h-[318px] flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="relative mb-2 block h-24 w-40" aria-hidden>
              <span className="absolute top-4 left-0 h-20 w-32 rounded-xl border bg-muted/60" />
              <span className="absolute top-0 left-4 grid h-20 w-34 grid-cols-2 gap-1.5 rounded-xl border bg-background shadow-card p-2.5 shadow-affordance-bordered">
                <span className="rounded-md bg-muted" />
                <span className="rounded-md bg-muted" />
                <span className="col-span-2 h-1.5 w-2/3 rounded bg-muted" />
              </span>
              <Folder className="absolute top-1 right-1 size-5 fill-brand text-brand" />
            </span>
            <p className="text-title font-semibold">
              {all.length === 0 ? "Aucun projet pour l'instant" : "Aucun projet ne correspond"}
            </p>
            <p className="max-w-[52ch] text-lead text-muted-foreground">
              {all.length === 0
                ? "Un projet réunit votre ebook, vos visuels, vos vidéos et vos textes de vente."
                : "Modifiez la recherche ou le statut pour retrouver vos projets."}
            </p>
            {all.length === 0 && (
              <Button asChild>
                <Link to="/projets/nouveau">Créer mon premier projet</Link>
              </Button>
            )}
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((project) => <ProjectCard key={project.id} project={project} />)}
        </div>
      </div>
    </>
  );
}
