import {
  AlignLeft,
  BookOpen,
  Check,
  FileDown,
  FilePenLine,
  ImageIcon,
  Lightbulb,
  ListOrdered,
  Lock,
  type LucideIcon,
  PenLine,
  SlidersHorizontal,
  Sparkles,
  Type,
} from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCreditCheck } from "@/features/credits/use-credits";
import { JobProgress } from "@/features/jobs/job-progress";
import { isActive, type JobView } from "@/features/jobs/jobs-cache";
import { useJob } from "@/features/jobs/use-job";
import { useCreateJob } from "@/features/jobs/use-jobs";
import { useCoverUrl } from "@/features/projects/cover";
import { formatCredits, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Ebook, useChapters, useEbookJob } from "./api";
import { LENGTHS, STEPS, TEMPLATES } from "./config";

/** One icon per step, in the order of STEPS. */
export const STEP_ICONS: LucideIcon[] = [
  Lightbulb,
  Type,
  AlignLeft,
  SlidersHorizontal,
  ListOrdered,
  PenLine,
  ImageIcon,
  FilePenLine,
  FileDown,
];

function LiveJobProgress({ job }: { job: JobView }) {
  const live = useJob(job.id);
  return <JobProgress job={live.data ?? job} />;
}

/**
 * Launches one generation for the ebook: what it does and what it costs first, then the job live.
 * The result itself arrives in the ebook or its chapters, written by the server.
 */
export function GenerateAction({ kind, ebookId, projectId, input, label, hint, chapterId, disabled }: {
  kind: string;
  ebookId: string;
  projectId: string;
  input: Record<string, unknown>;
  label: string;
  hint?: string;
  chapterId?: string;
  disabled?: boolean;
}) {
  const check = useCreditCheck(kind);
  const latest = useEbookJob(ebookId, [kind], chapterId);
  const createJob = useCreateJob();
  const job = latest.data;
  const running = isActive(job);
  // A failure is only shown until something else is launched.
  const showFailure = job?.status === "failed";

  if (check.cost === undefined && !check.loading) return null;

  function launch() {
    createJob.mutate(
      { kind, projectId, input },
      { onError: (error) => toast.error(error.message) },
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {job && (running || showFailure) && <LiveJobProgress job={job} />}
      {!running && (
        <div className="flex flex-col gap-3 rounded-xl border bg-muted/50 p-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-background text-brand-ink shadow-affordance-raised">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-body font-medium">{label}</p>
              <p className={cn("text-caption", check.affordable ? "text-muted-foreground" : "text-destructive")}>
                {check.cost === undefined
                  ? "Calcul du coût…"
                  : check.affordable
                  ? `${formatCredits(check.cost)} · solde après lancement : ${formatCredits(check.available - check.cost)}`
                  : `${formatCredits(check.cost)} · solde insuffisant (${formatCredits(check.available)} disponibles)`}
              </p>
              {hint && <p className="text-caption text-muted-foreground">{hint}</p>}
            </div>
          </div>
          <Button
            type="button"
            className="shrink-0 self-start sm:self-center"
            onClick={launch}
            disabled={disabled || check.cost === undefined || !check.affordable || createJob.isPending}
          >
            <Sparkles data-icon="inline-start" />
            {createJob.isPending ? "Lancement…" : `Lancer · ${check.cost !== undefined ? formatCredits(check.cost) : "…"}`}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Cover artwork with the title typeset over it, as on the PDF cover. */
export function CoverArt({ path, title, subtitle, author, className }: {
  path: string;
  title: string;
  subtitle?: string | null;
  author?: string | null;
  className?: string;
}) {
  const url = useCoverUrl(path);
  return (
    <div className={cn("relative aspect-[148/210] overflow-hidden rounded-md bg-neutral-800 text-white", className)}>
      {url.data && <img src={url.data} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
      <div className="absolute inset-x-[9%] top-[11%] [text-shadow:0_1px_6px_rgba(0,0,0,.4)]">
        <p className="text-[0.95em] leading-tight font-bold">{title}</p>
        {subtitle && <p className="mt-1 text-[0.6em] leading-snug">{subtitle}</p>}
      </div>
      {author && (
        <p className="absolute inset-x-[9%] bottom-[8%] text-[0.5em] tracking-wider uppercase [text-shadow:0_1px_6px_rgba(0,0,0,.4)]">
          {author}
        </p>
      )}
    </div>
  );
}

/** The nine steps as underlined tabs with icons; steps not reached yet stay closed. */
export function EbookStepper({ reached, current, onSelect }: {
  reached: number;
  current: number;
  onSelect(step: number): void;
}) {
  const navRef = useRef<HTMLElement>(null);
  // On a 360 px screen the tabs overflow: keep the current step in view, without scrolling the page.
  useEffect(() => {
    const nav = navRef.current;
    const tab = nav?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!nav || !tab) return;
    nav.scrollTo({ left: tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [current]);

  return (
    <nav
      ref={navRef}
      aria-label="Étapes de l'ebook"
      className="-mx-4 overflow-x-auto border-b px-4 [scrollbar-width:none] md:-mx-6 md:px-6"
    >
      <ol className="flex min-w-max gap-1">
        {STEPS.map((label, i) => {
          const step = i + 1;
          const available = step <= reached;
          const done = step < reached;
          const Icon = available ? STEP_ICONS[i] : Lock;
          return (
            <li key={label}>
              <button
                type="button"
                disabled={!available}
                onClick={() => onSelect(step)}
                aria-current={step === current ? "step" : undefined}
                className={cn(
                  "-mb-px flex h-10 items-center gap-1.5 border-b-2 px-2.5 text-body whitespace-nowrap transition-colors",
                  step === current
                    ? "border-brand-ink font-semibold text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                  !available && "opacity-50",
                )}
              >
                {done && step !== current
                  ? (
                    <span className="grid size-4 place-items-center rounded-full bg-success text-white">
                      <Check className="size-2.5" strokeWidth={3} aria-hidden />
                    </span>
                  )
                  : <Icon className="size-4" aria-hidden />}
                {label}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * A step: its title and what it does, its content, then a bar of actions that stays at the bottom of the
 * screen while the step is long.
 */
export function StepSection({ title, description, children, footer }: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2 className="text-title font-semibold">{title}</h2>
        {description && <p className="max-w-2xl text-body text-muted-foreground">{description}</p>}
      </header>
      {children}
      {footer && (
        <div className="sticky bottom-[calc(52px+env(safe-area-inset-bottom))] z-10 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:bottom-0 md:-mx-6 md:px-6">
          {footer}
        </div>
      )}
    </section>
  );
}

/** A titled panel inside a step. */
export function Panel({ icon: Icon, title, aside, children, className }: {
  icon?: LucideIcon;
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-3 rounded-card border bg-card p-3", className)}>
      {(title || aside) && (
        <div className="flex min-h-7 items-center gap-2">
          {Icon && <Icon className="size-4 text-muted-foreground" aria-hidden />}
          {title && <h3 className="text-body text-muted-foreground">{title}</h3>}
          {aside && <div className="ml-auto flex items-center gap-2">{aside}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

/** A choice among options, as a selectable card: icon, name, description, check mark when chosen. */
export function OptionCard({ name, value, checked, disabled, onChange, title, description, icon: Icon, leading, extra }: {
  name: string;
  value: string;
  checked: boolean;
  disabled?: boolean;
  onChange(value: string): void;
  title: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  /** Shown instead of an icon, e.g. a rank medal. */
  leading?: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <label
      className={cn(
        "group relative flex cursor-pointer gap-3 rounded-xl border bg-card p-3 pr-9 transition-[border-color,box-shadow] hover:border-foreground/35",
        "has-[:checked]:border-brand has-[:checked]:ring-1 has-[:checked]:ring-brand has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50",
        "has-[:disabled]:cursor-default has-[:disabled]:opacity-60 has-[:disabled]:hover:border-border",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
        className="sr-only"
      />
      {leading}
      {Icon && (
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground transition-colors group-has-[:checked]:bg-brand-tint group-has-[:checked]:text-brand-ink">
          <Icon className="size-4" aria-hidden />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-semibold">{title}</span>
        {description && <span className="text-caption text-muted-foreground">{description}</span>}
        {extra}
      </span>
      <span
        className="absolute top-3 right-3 grid size-4 place-items-center rounded-full border bg-background text-white transition-colors group-has-[:checked]:border-brand group-has-[:checked]:bg-brand"
        aria-hidden
      >
        <Check className="size-2.5 opacity-0 group-has-[:checked]:opacity-100" strokeWidth={3} />
      </span>
    </label>
  );
}

const MEDALS = [
  "bg-[#f5b02a] text-[#3a2600]",
  "bg-[#d7dde6] text-[#222831]",
  "bg-[#e08b3a] text-[#2e1500]",
];

/** Rank of a proposal, as the reference's ranking medals. */
export function Medal({ rank, className }: { rank: number; className?: string }) {
  return (
    <span
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full text-micro font-bold ring-1 ring-black/10",
        MEDALS[rank - 1] ?? "bg-[#2b3038] text-white",
        className,
      )}
    >
      {rank}
    </span>
  );
}

function AsideRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-caption">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

/** The book as it stands, beside the steps on large screens. */
export function BookAside({ ebook, projectName }: { ebook: Ebook | null; projectName: string }) {
  const chapters = useChapters(ebook?.id);
  const list = chapters.data ?? [];
  const words = list.reduce((sum, c) => sum + c.word_count, 0);
  const title = ebook?.title ?? projectName;

  return (
    <aside className="flex flex-col gap-3 rounded-card border bg-card p-3 xl:sticky xl:top-4" aria-label="Votre livre">
      <div className="flex items-center gap-2 text-body text-muted-foreground">
        <BookOpen className="size-4" aria-hidden /> Votre livre
      </div>
      <div className="flex items-center justify-center rounded-lg bg-muted/60 p-4">
        {ebook?.cover_path
          ? (
            <CoverArt
              path={ebook.cover_path}
              title={title}
              subtitle={ebook.subtitle}
              author={ebook.author_name}
              className="w-32 text-[11px] shadow-raised"
            />
          )
          : (
            <div className="flex aspect-[148/210] w-32 flex-col justify-between rounded-md border bg-background p-3 shadow-raised">
              <p className="line-clamp-4 text-caption leading-tight font-bold">{title}</p>
              <p className="text-micro tracking-wider text-muted-foreground uppercase">{ebook?.author_name ?? "Auteur"}</p>
            </div>
          )}
      </div>
      {ebook?.subtitle && <p className="text-caption text-muted-foreground">{ebook.subtitle}</p>}
      <div className="divide-y divide-border/60">
        <AsideRow label="Gabarit" value={ebook?.template ? TEMPLATES[ebook.template].label : "—"} />
        <AsideRow label="Longueur" value={ebook?.length ? `${LENGTHS[ebook.length].label} · ${LENGTHS[ebook.length].pages}` : "—"} />
        <AsideRow label="Ton" value={ebook?.tone ?? "—"} />
        <AsideRow label="Chapitres" value={list.length > 0 ? formatInteger(list.length) : "—"} />
        <AsideRow label="Mots" value={words > 0 ? formatInteger(words) : "—"} />
      </div>
    </aside>
  );
}

export function LockedNotice() {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border bg-muted/50 px-4 py-2.5 text-body text-muted-foreground">
      <Lock className="size-4 shrink-0" aria-hidden />
      La rédaction a commencé : cette étape est figée. Les chapitres se modifient dans l'éditeur.
    </div>
  );
}
