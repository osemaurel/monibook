import { ArrowRight, Check, CircleCheck, ImageIcon, ListChecks, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentProject } from "@/features/projects/project-context";
import { formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Chapter, useChapters, useCoverProposals } from "../api";
import { CoverArt, GenerateAction, Medal, Panel, StepSection } from "../components";
import { LENGTHS } from "../config";
import { type EbookStepProps, useAdvance } from "./shared";

/** One chapter on the writing line: its node, its title, where it stands. */
function ChapterLine({ chapter, index }: { chapter: Chapter; index: number }) {
  const written = chapter.status === "written";
  const writing = chapter.status === "writing";
  return (
    <li className="relative flex items-center gap-3 py-2">
      <span
        className={cn(
          "relative z-10 grid size-8 shrink-0 place-items-center rounded-full border bg-muted",
          written && "border-success/40 bg-success-background text-success",
          writing && "border-brand/40 bg-brand-tint text-brand-ink",
        )}
      >
        {written
          ? <Check className="size-3.5" strokeWidth={3} aria-hidden />
          : writing
          ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
          : <span className="text-micro font-semibold text-muted-foreground tabular-nums">{index + 1}</span>}
      </span>
      <span className={cn("min-w-0 flex-1 truncate text-body", written || writing ? "font-medium" : "text-muted-foreground")}>
        {chapter.title}
      </span>
      <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
        {written ? `${formatInteger(chapter.word_count)} mots` : writing ? "En cours…" : "En attente"}
      </span>
    </li>
  );
}

function Kpi({ label, value, dot }: { label: string; value: string; dot?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="flex items-center gap-1.5 text-caption font-medium">
        {dot && <span className={cn("size-1.5 rounded-full", dot)} aria-hidden />}
        {label}
      </span>
      <span className="text-lg font-semibold tabular-nums">{value}</span>
    </div>
  );
}

export function WritingStep({ ebook, goTo }: EbookStepProps) {
  const project = useCurrentProject();
  const chapters = useChapters(ebook.id);
  const { advance, pending } = useAdvance(ebook, goTo);
  const list = chapters.data ?? [];
  const written = list.filter((c) => c.status === "written").length;
  const words = list.reduce((sum, c) => sum + c.word_count, 0);
  const progress = list.length > 0 ? Math.round((written / list.length) * 100) : 0;
  const kind = ebook.length ? LENGTHS[ebook.length].writeKind : null;

  return (
    <StepSection
      title="Rédaction"
      description="Monibook prépare la bible du livre, rédige chaque chapitre avec elle et le résumé des chapitres précédents, puis vérifie la cohérence de l'ensemble."
      footer={ebook.written_at && (
        <Button disabled={pending} onClick={() => (ebook.step >= 7 ? goTo(7) : advance({}, 7))}>
          Continuer vers la couverture <ArrowRight data-icon="inline-end" />
        </Button>
      )}
    >
      {ebook.written_at
        ? (
          <div className="flex items-center gap-2.5 rounded-lg border border-success/30 bg-success-background px-4 py-2.5 text-body">
            <CircleCheck className="size-4 shrink-0 text-success" aria-hidden />
            Votre ebook est rédigé : {list.length} chapitres, {formatInteger(words)} mots.
          </div>
        )
        : kind && (
          <GenerateAction
            kind={kind}
            ebookId={ebook.id}
            projectId={project.id}
            input={{ ebook_id: ebook.id }}
            label="Rédiger l'ebook"
            hint="Vous pouvez fermer cette page : la rédaction continue et chaque chapitre est enregistré dès qu'il est écrit."
          />
        )}

      <Panel icon={ListChecks} title="Avancement">
        <div className="flex flex-wrap gap-x-10 gap-y-3 border-b-2 border-brand-ink pb-3 sm:w-fit sm:pr-10">
          <Kpi label="Chapitres rédigés" value={`${written} / ${list.length}`} dot="bg-brand" />
          <Kpi label="Mots" value={formatInteger(words)} dot="bg-success" />
          <Kpi label="Progression" value={`${progress} %`} />
        </div>
        {chapters.isPending && <Skeleton className="h-40 w-full rounded-lg" />}
        {list.length > 0 && (
          <ol className="relative before:absolute before:top-4 before:bottom-4 before:left-4 before:w-px before:bg-border">
            {list.map((chapter, index) => <ChapterLine key={chapter.id} chapter={chapter} index={index} />)}
          </ol>
        )}
      </Panel>
    </StepSection>
  );
}

export function CoverStep({ ebook, goTo }: EbookStepProps) {
  const project = useCurrentProject();
  const proposals = useCoverProposals(project.id);
  const [selected, setSelected] = useState(ebook.cover_path);
  const { advance, pending } = useAdvance(ebook, goTo);
  const list = proposals.data ?? [];

  return (
    <StepSection
      title="Couverture"
      description="Choisissez une illustration. Le titre et le nom de l'auteur sont composés par-dessus, comme dans le PDF."
      footer={
        <Button disabled={!selected || pending} onClick={() => advance({ cover_path: selected }, 8)}>
          Valider cette couverture <ArrowRight data-icon="inline-end" />
        </Button>
      }
    >
      <GenerateAction
        kind="ebook_cover"
        ebookId={ebook.id}
        projectId={project.id}
        input={{ ebook_id: ebook.id }}
        label={list.length > 0 ? "Générer 3 nouvelles propositions" : "Générer 3 propositions"}
      />
      <Panel icon={ImageIcon} title="Propositions" aside={list.length > 0 && <span className="text-caption text-muted-foreground">{list.length}</span>}>
        {proposals.isPending && <Skeleton className="h-64 w-full rounded-lg" />}
        {proposals.isSuccess && list.length === 0 && (
          <p className="flex min-h-[168px] items-center justify-center rounded-lg bg-muted p-4 text-center text-caption text-muted-foreground">
            Les couvertures proposées apparaîtront ici.
          </p>
        )}
        {list.length > 0 && (
          <div role="radiogroup" aria-label="Propositions de couverture" className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {list.map((proposal, index) => {
              const checked = selected === proposal.storage_path;
              return (
                <button
                  key={proposal.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-label={`Couverture ${index + 1}`}
                  onClick={() => setSelected(proposal.storage_path)}
                  className={cn(
                    "relative flex flex-col gap-2 rounded-xl border bg-card shadow-card p-2 text-left transition-[border-color,box-shadow] hover:border-foreground/35",
                    checked && "border-brand ring-1 ring-brand",
                  )}
                >
                  <span className="flex items-center justify-center rounded-lg bg-muted/60 p-3 text-[13px]">
                    <CoverArt
                      path={proposal.storage_path}
                      title={ebook.title ?? ""}
                      subtitle={ebook.subtitle}
                      author={ebook.author_name}
                      className="w-full max-w-40 shadow-raised"
                    />
                  </span>
                  <span className="flex items-center gap-2 px-1 pb-1">
                    <Medal rank={index + 1} className="size-5" />
                    <span className="text-caption font-medium">Proposition {index + 1}</span>
                  </span>
                  <span
                    className={cn(
                      "absolute top-3 right-3 grid size-5 place-items-center rounded-full border bg-background text-white",
                      checked && "border-brand bg-brand",
                    )}
                    aria-hidden
                  >
                    {checked && <Check className="size-3" strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Panel>
    </StepSection>
  );
}
