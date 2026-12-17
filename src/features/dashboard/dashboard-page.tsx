import { ChevronRight, Folder, History, Search } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useProfile } from "@/features/auth/use-profile";
import { useBalance } from "@/features/credits/use-credits";
import { jobKindLabel } from "@/features/jobs/job-kinds";
import { useActiveJobs } from "@/features/jobs/use-jobs";
import { usePublishedNiches } from "@/features/niches/api";
import { usePaymentAvailability } from "@/features/payments/api";
import { PROJECT_STATUS_LABELS, type Project } from "@/features/projects/project";
import { ProjectCover } from "@/features/projects/project-cover";
import { useProjects } from "@/features/projects/use-projects";
import { useModuleSwitches } from "@/features/settings/public-settings";
import { formatInteger } from "@/lib/format";

/** A home card: a 304 px tile with a grey preview and a caption row. */
function HomeCard({ to, preview, caption, action, label }: {
  to: string;
  preview: ReactNode;
  caption?: string;
  label?: string;
  action?: { to: string; text: string };
}) {
  return (
    <section className="group/card relative flex h-[304px] w-[304px] shrink-0 flex-col overflow-hidden rounded-card border bg-card p-2 pb-0 transition-[border-color] duration-150 hover:border-foreground/35">
      <Link to={to} className="absolute inset-0 rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={caption ?? label} />
      <div className="pointer-events-none relative flex min-h-0 flex-1 overflow-hidden rounded-card bg-secondary">
        {preview}
      </div>
      <div className="pointer-events-none relative flex h-13 shrink-0 items-center justify-between gap-2 px-3">
        {caption && <span className="truncate text-caption font-medium text-foreground">{caption}</span>}
        {label && <span className="text-micro tracking-wider text-muted-foreground uppercase">{label}</span>}
        {action && (
          <Link
            to={action.to}
            className="pointer-events-auto shrink-0 rounded-md px-1.5 py-1 text-caption text-muted-foreground transition-colors hover:text-foreground"
          >
            {action.text} →
          </Link>
        )}
      </div>
    </section>
  );
}

function CenteredPreview({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-caption text-muted-foreground">{text}</p>
      {action}
    </div>
  );
}

function ProjectRow({ project }: { project: Project }) {
  const done = Object.values(project.done_jobs_by_kind).reduce((sum, n) => sum + n, 0);
  return (
    <li>
      <Link
        to={`/projets/${project.id}`}
        className="pointer-events-auto flex h-12 items-center gap-2.5 rounded-lg px-2 transition-colors hover:bg-ghost-hover"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-card shadow-affordance-raised">
          <Folder className="size-4 text-muted-foreground" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body font-medium">{project.name}</span>
          <span className="text-caption text-muted-foreground">
            {PROJECT_STATUS_LABELS[project.status]} · {done} {done > 1 ? "créations" : "création"}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ProjectsCard({ projects }: { projects: Project[] }) {
  const [tab, setTab] = useState("recent");
  const inProgress = projects.filter((p) => p.status === "draft" || p.status === "in_progress");
  const shown = (tab === "recent" ? projects : inProgress).slice(0, 4);
  return (
    <HomeCard
      to="/projets"
      label="Projets"
      preview={
        <div className="flex size-full min-w-0 flex-col px-0.5 py-1.5">
          <div className="pointer-events-auto flex h-8 items-center gap-2 px-2">
            <Tabs value={tab} onValueChange={setTab} className="gap-0">
              <TabsList variant="line" className="h-8 gap-3 border-b-0 px-1">
                <TabsTrigger value="recent" className="h-8! px-0!">Récents</TabsTrigger>
                <TabsTrigger value="active" className="h-8! px-0!">En cours</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          {shown.length === 0
            ? <CenteredPreview text={tab === "recent" ? "Vos projets apparaîtront ici." : "Aucun projet en cours."} />
            : <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden">{shown.map((p) => <ProjectRow key={p.id} project={p} />)}</ul>}
          <Link
            to="/projets"
            aria-label="Tous les projets"
            className="pointer-events-auto absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-background shadow-affordance-raised transition-colors hover:bg-secondary"
          >
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        </div>
      }
    />
  );
}

function ActivityCard() {
  const jobs = useActiveJobs();
  const projects = useProjects();
  const names = new Map(projects.data?.map((p) => [p.id, p.name]));
  const list = jobs.data?.jobs ?? [];
  return (
    <HomeCard
      to="/#activite"
      label="Activité"
      preview={list.length === 0
        ? (
          <CenteredPreview
            text="Chaque génération lancée apparaît ici avec sa progression, même si vous fermez la page."
            action={
              <Button size="sm" className="pointer-events-auto" asChild>
                <Link to="/projets/nouveau">Nouveau projet</Link>
              </Button>
            }
          />
        )
        : (
          <ul className="flex size-full flex-col gap-1 p-3">
            {list.slice(0, 4).map((job) => (
              <li key={job.id}>
                <Link
                  to={`/projets/${job.project_id}/generations/${job.id}`}
                  className="pointer-events-auto flex flex-col gap-1.5 rounded-lg bg-card p-2.5 shadow-affordance-raised"
                >
                  <span className="flex items-center justify-between gap-2 text-caption">
                    <span className="truncate font-medium">{jobKindLabel(job.kind)}</span>
                    <span className="text-muted-foreground tabular-nums">{job.progress} %</span>
                  </span>
                  <span className="truncate text-micro text-muted-foreground">{names.get(job.project_id)}</span>
                  <span className="h-1 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-brand-solid" style={{ width: `${job.progress}%` }} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    />
  );
}

function NichesCard() {
  const niches = usePublishedNiches();
  const top = [...(niches.data ?? [])].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 4);
  return (
    <HomeCard
      to="/niches"
      caption="Trouver une niche"
      action={{ to: "/niches", text: "Tout voir" }}
      preview={top.length === 0
        ? <CenteredPreview text="Les niches sélectionnées par l'équipe apparaîtront ici avec leur score." />
        : (
          <ul className="flex size-full flex-col gap-1 p-3">
            {top.map((niche, i) => (
              <li key={niche.id} className="flex h-11 items-center gap-2.5 rounded-lg bg-card px-2.5 shadow-affordance-raised">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-foreground/80 text-micro font-bold text-background">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-caption font-medium">{niche.name}</span>
                <span className="text-caption text-muted-foreground tabular-nums">
                  {niche.score === null ? "À analyser" : `${niche.score}/100`}
                </span>
              </li>
            ))}
          </ul>
        )}
    />
  );
}

function CreditsCard() {
  const balance = useBalance();
  const payments = usePaymentAvailability();
  return (
    <HomeCard
      to="/credits"
      caption="Crédits"
      action={{ to: "/credits", text: "Historique" }}
      preview={
        <CenteredPreview
          text="Le coût de chaque création est affiché avant son lancement."
          action={
            <>
              <span className="text-stat font-semibold tabular-nums">
                {balance.data ? formatInteger(balance.data.available) : "…"}
              </span>
              {payments.data && (
                <Button size="sm" className="pointer-events-auto" asChild>
                  <Link to="/credits">Acheter des crédits</Link>
                </Button>
              )}
            </>
          }
        />
      }
    />
  );
}

/** Search over the member's projects and the published niches. */
function HomeSearch({ projects }: { projects: Project[] }) {
  const navigate = useNavigate();
  const niches = usePublishedNiches();
  const switches = useModuleSwitches();
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase("fr");
  const results = q.length === 0
    ? []
    : [
      ...projects.filter((p) => p.name.toLocaleLowerCase("fr").includes(q)).slice(0, 5).map((p) => ({
        to: `/projets/${p.id}`,
        title: p.name,
        kind: "Projet",
      })),
      ...(switches.niches ? niches.data ?? [] : []).filter((n) => n.name.toLocaleLowerCase("fr").includes(q)).slice(0, 5)
        .map((n) => ({ to: `/niches/${n.id}`, title: n.name, kind: "Niche" })),
    ];

  return (
    <div className="relative w-full max-w-3xl">
      <form
        className="relative flex items-center gap-1 rounded-xl border bg-background p-1 shadow-affordance-bordered has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-ring"
        onSubmit={(event) => {
          event.preventDefault();
          if (results[0]) navigate(results[0].to);
        }}
        role="search"
      >
        <span className="grid size-9 shrink-0 place-items-center text-muted-foreground">
          <Search className="size-4" aria-hidden />
        </span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Rechercher un projet ou une niche…"
          aria-label="Rechercher un projet ou une niche"
          className="h-9 min-w-0 flex-1 bg-transparent pr-3 text-base text-foreground outline-none placeholder:text-muted-foreground md:text-body"
        />
      </form>
      {q.length > 0 && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 flex flex-col gap-0.5 rounded-xl border bg-popover p-1.5 text-left shadow-raised">
          {results.length === 0 && <p className="px-2 py-2 text-body text-muted-foreground">Aucun résultat.</p>}
          {results.map((r) => (
            <Link key={r.to} to={r.to} className="flex h-9 items-center justify-between gap-3 rounded-lg px-2 text-body hover:bg-ghost-hover">
              <span className="truncate">{r.title}</span>
              <span className="shrink-0 text-caption text-muted-foreground">{r.kind}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

const HOME_GLOW = [
  "radial-gradient(22% 55% at 12% 55%, rgba(216,203,134,.45), rgba(216,203,134,0))",
  "radial-gradient(26% 60% at 34% 60%, rgba(255,160,90,.32), rgba(255,160,90,0))",
  "radial-gradient(26% 60% at 64% 55%, rgba(158,150,255,.35), rgba(158,150,255,0))",
  "radial-gradient(24% 55% at 88% 50%, rgba(165,192,255,.4), rgba(165,192,255,0))",
].join(", ");

export function DashboardPage() {
  const profile = useProfile();
  const projects = useProjects();
  const switches = useModuleSwitches();
  const list = projects.data ?? [];
  const recent = [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 3);
  const firstName = profile.data?.display_name?.trim().split(/\s+/)[0];

  return (
    <div className="flex grow flex-col gap-8">
      <section className="relative isolate flex min-h-[204px] grow flex-col items-center justify-center gap-5 py-3 text-center md:min-h-[340px] md:gap-[clamp(1.25rem,4.39vh,2.5rem)] md:pt-6 md:pb-0">
        {/* The pastel glow of the public home page, behind the welcome (light theme only). */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-[38%] -z-10 h-56 opacity-80 blur-2xl dark:hidden"
          style={{ background: HOME_GLOW }}
        />
        <div>
          <BrandMark className="mx-auto size-11" />
          <h1 className="mt-3 text-[28px] leading-[1.15] font-semibold tracking-[-0.05em] text-balance md:text-[32px]">
            Bon retour{firstName ? <>, <em className="not-italic">{firstName}.</em></> : "."}
          </h1>
        </div>
        <div className="flex w-full max-w-4xl flex-col items-center gap-4">
          <HomeSearch projects={list} />
          <div className="w-full overflow-x-auto py-1.5 [scrollbar-width:none]">
          <div className="mx-auto flex w-max min-w-full items-center justify-start gap-2 sm:justify-center">
            {projects.isSuccess && recent.length === 0 && (
              <span className="text-body text-muted-foreground">Aucun projet pour l'instant.</span>
            )}
            {recent.map((project) => (
              <Button key={project.id} variant="secondary" className="h-8 gap-2 py-1 pr-3 pl-1.5 font-normal text-muted-foreground" asChild>
                <Link to={`/projets/${project.id}`}>
                  <span className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
                    <ProjectCover path={project.cover_path} className="w-4 rounded-[2px]" />
                  </span>
                  <span className="max-w-40 truncate">{project.name}</span>
                </Link>
              </Button>
            ))}
            <span className="mx-1 h-4 w-px shrink-0 bg-border" />
            <Button variant="secondary" className="pr-3 pl-2 text-muted-foreground" asChild>
              <Link to="/credits"><History data-icon="inline-start" /> Historique</Link>
            </Button>
          </div>
          </div>
        </div>
      </section>

      <div id="activite" className="-mx-4 flex min-w-0 scroll-mt-4 gap-4 overflow-x-auto px-4 pt-1 pb-3 sm:-mx-8 sm:px-8 lg:-mx-10 lg:px-10 [scrollbar-width:thin]">
        <ProjectsCard projects={list} />
        <ActivityCard />
        {switches.niches && <NichesCard />}
        <CreditsCard />
      </div>
    </div>
  );
}

