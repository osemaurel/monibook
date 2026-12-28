import { History, Search } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/features/auth/use-profile";
import { useBalance } from "@/features/credits/use-credits";
import { jobKindLabel } from "@/features/jobs/job-kinds";
import { useActiveJobs } from "@/features/jobs/use-jobs";
import { usePublishedNiches } from "@/features/niches/api";
import { usePaymentAvailability } from "@/features/payments/api";
import type { Project } from "@/features/projects/project";
import { ProjectCover } from "@/features/projects/project-cover";
import { useProjects } from "@/features/projects/use-projects";
import { useModuleSwitches } from "@/features/settings/public-settings";
import { formatInteger } from "@/lib/format";
import { type Illustration, ILLUSTRATIONS } from "./illustrations";

/** A home card: an illustration, a title, a short line of live information and one action. */
function HomeCard({ to, image, title, label, children, action }: {
  to: string;
  image: Illustration;
  title: ReactNode;
  label: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <section className="group/card relative flex w-[304px] shrink-0 flex-col overflow-hidden rounded-card border bg-card p-2 shadow-card transition-[border-color] duration-150 hover:border-foreground/35">
      <Link to={to} className="absolute inset-0 rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={label} />
      <img
        src={image.src}
        srcSet={image.srcSet}
        sizes="288px"
        width={288}
        height={162}
        alt=""
        loading="lazy"
        decoding="async"
        className="pointer-events-none aspect-video w-full rounded-xl bg-muted object-cover"
      />
      <div className="pointer-events-none flex min-h-[150px] flex-1 flex-col gap-1 px-2.5 pt-3.5 pb-2">
        <h2 className="text-lead font-semibold">{title}</h2>
        <div className="text-body text-muted-foreground">{children}</div>
        <div className="pointer-events-auto mt-auto flex pt-3">{action}</div>
      </div>
    </section>
  );
}

function CardButton({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Button variant="secondary" asChild>
      <Link to={to}>{children}</Link>
    </Button>
  );
}

function ProjectsCard({ projects }: { projects: Project[] }) {
  const inProgress = projects.filter((p) => p.status === "draft" || p.status === "in_progress").length;
  const count = projects.length;
  return (
    <HomeCard
      to="/projets"
      image={ILLUSTRATIONS.projects}
      title="Vos projets"
      label="Vos projets"
      action={count === 0
        ? <CardButton to="/projets/nouveau">Créer un projet</CardButton>
        : <CardButton to="/projets">Voir les projets</CardButton>}
    >
      {count === 0
        ? "Un projet réunit votre ebook, vos visuels, vos vidéos et vos textes de vente."
        : `${count} ${count > 1 ? "projets" : "projet"}, dont ${inProgress} en cours.`}
    </HomeCard>
  );
}

function ActivityCard() {
  const jobs = useActiveJobs();
  const list = jobs.data?.jobs ?? [];
  const first = list[0];
  return (
    <HomeCard
      to="/#activite"
      image={ILLUSTRATIONS.activity}
      title={list.length > 1 ? `${list.length} générations en cours` : "Générations en cours"}
      label="Générations en cours"
      action={first
        ? <CardButton to={`/projets/${first.project_id}/generations/${first.id}`}>Suivre la progression</CardButton>
        : <CardButton to="/projets/nouveau">Nouveau projet</CardButton>}
    >
      {list.length === 0
        ? "Chaque génération lancée apparaît ici avec sa progression, même si vous fermez la page."
        : (
          <ul className="flex flex-col gap-2 pt-1">
            {list.slice(0, 2).map((job) => (
              <li key={job.id} className="flex flex-col gap-1">
                <span className="flex items-center justify-between gap-2 text-caption">
                  <span className="truncate font-medium text-foreground">{jobKindLabel(job.kind)}</span>
                  <span className="tabular-nums">{job.progress} %</span>
                </span>
                <span className="h-1 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-brand" style={{ width: `${job.progress}%` }} />
                </span>
              </li>
            ))}
          </ul>
        )}
    </HomeCard>
  );
}

function NichesCard() {
  const niches = usePublishedNiches();
  const top = [...(niches.data ?? [])]
    .filter((n) => n.score !== null)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  return (
    <HomeCard
      to="/niches"
      image={ILLUSTRATIONS.niches}
      title="Trouver une niche"
      label="Trouver une niche"
      action={<CardButton to="/niches">Explorer les niches</CardButton>}
    >
      {top
        ? <>En tête : <span className="font-medium text-foreground">{top.name}</span>, {top.score}/100.</>
        : "Les niches sélectionnées par l'équipe, avec la demande et la concurrence."}
    </HomeCard>
  );
}

function CreditsCard() {
  const balance = useBalance();
  const payments = usePaymentAvailability();
  return (
    <HomeCard
      to="/credits"
      image={ILLUSTRATIONS.credits}
      title={balance.data ? `${formatInteger(balance.data.available)} crédits` : "Crédits"}
      label="Crédits"
      action={payments.data
        ? <CardButton to="/credits">Acheter des crédits</CardButton>
        : <CardButton to="/credits">Voir l'historique</CardButton>}
    >
      Le coût de chaque création est affiché avant son lancement.
    </HomeCard>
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
        className="relative flex items-center gap-1 rounded-xl border bg-background shadow-card p-1 shadow-affordance-bordered has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-ring"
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

export function DashboardPage() {
  const profile = useProfile();
  const projects = useProjects();
  const switches = useModuleSwitches();
  const list = projects.data ?? [];
  const recent = [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 3);
  const firstName = profile.data?.display_name?.trim().split(/\s+/)[0];

  return (
    <div className="flex grow flex-col gap-8">
      <section className="flex min-h-[204px] grow flex-col items-center justify-center gap-5 py-3 text-center md:min-h-[340px] md:gap-[clamp(1.25rem,4.39vh,2.5rem)] md:pt-6 md:pb-0">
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

