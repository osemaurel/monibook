import { ArrowDown, ArrowRight, ArrowUp, ListOrdered, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentProject } from "@/features/projects/project-context";
import { cn } from "@/lib/utils";
import { type Chapter, ebookErrorMessage, useChapterMutations, useChapters } from "../api";
import { GenerateAction, LockedNotice, Panel, StepSection } from "../components";
import { LENGTHS } from "../config";
import { type EbookStepProps, useAdvance } from "./shared";

function OutlineItem({ chapter, index, total, locked, mutations, chapters }: {
  chapter: Chapter;
  index: number;
  total: number;
  locked: boolean;
  mutations: ReturnType<typeof useChapterMutations>;
  chapters: Chapter[];
}) {
  const [title, setTitle] = useState(chapter.title);
  const [brief, setBrief] = useState(chapter.brief ?? "");

  useEffect(() => {
    setTitle(chapter.title);
    setBrief(chapter.brief ?? "");
  }, [chapter.title, chapter.brief]);

  function save() {
    const patch = {
      ...(title.trim() && title.trim() !== chapter.title ? { title: title.trim() } : {}),
      ...(brief.trim() !== (chapter.brief ?? "") ? { brief: brief.trim() || null } : {}),
    };
    if (Object.keys(patch).length === 0) return setTitle(chapter.title);
    mutations.update.mutate({ id: chapter.id, patch }, { onError: (e) => toast.error(ebookErrorMessage(e)) });
  }

  const fieldClass = "-mx-2 w-full rounded-md bg-transparent px-2 outline-none transition-colors read-only:cursor-default not-read-only:hover:bg-muted/60 not-read-only:focus:bg-background not-read-only:focus:ring-1 not-read-only:focus:ring-ring";

  return (
    <li className="group flex gap-3 p-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full border bg-muted text-caption font-semibold tabular-nums">
        {index + 1}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <input
          aria-label={`Titre du chapitre ${index + 1}`}
          value={title}
          maxLength={200}
          readOnly={locked}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={save}
          className={cn(fieldClass, "h-7 text-body font-semibold")}
        />
        <textarea
          aria-label={`Contenu prévu du chapitre ${index + 1}`}
          rows={2}
          maxLength={2000}
          value={brief}
          readOnly={locked}
          placeholder="Ce que le chapitre doit couvrir"
          onChange={(e) => setBrief(e.target.value)}
          onBlur={save}
          className={cn(fieldClass, "field-sizing-content resize-none py-1 text-caption text-muted-foreground placeholder:text-muted-foreground/70")}
        />
      </div>
      {!locked && (
        <div className="flex shrink-0 items-start gap-0.5 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          <Button variant="ghost" size="icon-xs" aria-label="Monter" disabled={index === 0} onClick={() => mutations.move(chapters, index, -1)}>
            <ArrowUp />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Descendre"
            disabled={index === total - 1}
            onClick={() => mutations.move(chapters, index, 1)}
          >
            <ArrowDown />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label="Supprimer ce chapitre" onClick={() => mutations.remove.mutate(chapter.id)}>
            <Trash2 />
          </Button>
        </div>
      )}
    </li>
  );
}

export function OutlineStep({ ebook, goTo }: EbookStepProps) {
  const project = useCurrentProject();
  const locked = !!ebook.bible;
  const chapters = useChapters(ebook.id);
  const mutations = useChapterMutations(ebook.id);
  const { advance, pending } = useAdvance(ebook, goTo);
  const [newTitle, setNewTitle] = useState("");
  const list = chapters.data ?? [];
  const range = ebook.length ? LENGTHS[ebook.length].chapters : null;
  const inRange = range ? list.length >= range[0] && list.length <= range[1] : true;

  function add(event: FormEvent) {
    event.preventDefault();
    if (!newTitle.trim()) return;
    mutations.add.mutate({ title: newTitle.trim() }, {
      onSuccess: () => setNewTitle(""),
      onError: (e) => toast.error(ebookErrorMessage(e)),
    });
  }

  return (
    <StepSection
      title="Plan"
      description="Le plan proposé suit votre gabarit. Renommez, réordonnez, ajoutez ou supprimez des chapitres : chaque ligne s'enregistre quand vous la quittez."
      footer={
        <Button disabled={list.length === 0 || pending} onClick={() => advance({}, 6)}>
          Valider le plan <ArrowRight data-icon="inline-end" />
        </Button>
      }
    >
      {locked ? <LockedNotice /> : (
        <GenerateAction
          kind="ebook_outline"
          ebookId={ebook.id}
          projectId={project.id}
          input={{ ebook_id: ebook.id }}
          label={list.length > 0 ? "Proposer un nouveau plan" : "Proposer le plan"}
          hint={list.length > 0 ? "Un nouveau plan remplace entièrement le plan ci-dessous." : undefined}
        />
      )}
      <Panel
        icon={ListOrdered}
        title="Chapitres"
        aside={range && (
          <span
            className={cn(
              "inline-flex h-6 items-center rounded-lg border bg-card px-2 text-caption tabular-nums",
              !inRange && "border-warning/40 text-warning",
            )}
          >
            {list.length} · recommandé {range[0]} à {range[1]}
          </span>
        )}
      >
        {chapters.isPending && <Skeleton className="h-40 w-full rounded-lg" />}
        {chapters.isSuccess && list.length === 0 && (
          <p className="flex min-h-[120px] items-center justify-center rounded-lg bg-muted p-4 text-center text-caption text-muted-foreground">
            Le plan apparaîtra ici. Vous pouvez aussi ajouter vos chapitres vous-même.
          </p>
        )}
        {list.length > 0 && (
          <ol className="flex flex-col divide-y rounded-lg border">
            {list.map((chapter, index) => (
              <OutlineItem
                key={chapter.id}
                chapter={chapter}
                index={index}
                total={list.length}
                locked={locked}
                mutations={mutations}
                chapters={list}
              />
            ))}
          </ol>
        )}
        {!locked && (
          <form onSubmit={add} className="flex items-center gap-2 rounded-lg border border-dashed p-1.5 pl-3">
            <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              aria-label="Titre du nouveau chapitre"
              placeholder="Ajouter un chapitre…"
              value={newTitle}
              maxLength={200}
              onChange={(e) => setNewTitle(e.target.value)}
              className="h-7 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-body"
            />
            <Button type="submit" variant="secondary" size="sm" disabled={!newTitle.trim() || mutations.add.isPending}>
              Ajouter
            </Button>
          </form>
        )}
      </Panel>
    </StepSection>
  );
}
