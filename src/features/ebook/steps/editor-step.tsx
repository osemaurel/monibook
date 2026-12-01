import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  FilePenLine,
  LoaderCircle,
  PenLine,
  Plus,
  RotateCw,
  Trash2,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentProject } from "@/features/projects/project-context";
import { formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Chapter, ebookErrorMessage, useChapterMutations, useChapters } from "../api";
import { GenerateAction, Panel, StepSection } from "../components";
import { markupToHtml } from "../markup";
import { type EbookStepProps, useAdvance } from "./shared";

function wordsLabel(chapter: Chapter): string {
  if (chapter.status === "writing") return "Rédaction en cours";
  return chapter.word_count > 0 ? `${formatInteger(chapter.word_count)} mots` : "Pas encore de texte";
}

/** The chapter being edited: title, text or preview, saving, regenerating, moving, deleting. */
function ChapterEditor({ ebookId, chapter, index, chapters, mutations }: {
  ebookId: string;
  chapter: Chapter;
  index: number;
  chapters: Chapter[];
  mutations: ReturnType<typeof useChapterMutations>;
}) {
  const project = useCurrentProject();
  const [title, setTitle] = useState(chapter.title);
  const [content, setContent] = useState(chapter.content ?? "");
  const [view, setView] = useState("text");
  const [instructions, setInstructions] = useState("");
  const rewriting = chapter.status === "writing";
  const dirty = title.trim() !== chapter.title || content !== (chapter.content ?? "");

  // A regenerated chapter replaces what is shown.
  useEffect(() => {
    setTitle(chapter.title);
    setContent(chapter.content ?? "");
  }, [chapter.title, chapter.content]);

  function save() {
    mutations.update.mutate(
      { id: chapter.id, patch: { title: title.trim() || chapter.title, content } },
      {
        onSuccess: () => toast.success("Chapitre enregistré."),
        onError: (e) => toast.error(ebookErrorMessage(e)),
      },
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Panel>
        <div className="flex items-center gap-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full border bg-muted text-caption font-semibold tabular-nums">
            {index + 1}
          </span>
          <input
            aria-label="Titre du chapitre"
            value={title}
            maxLength={200}
            disabled={rewriting}
            onChange={(e) => setTitle(e.target.value)}
            className="-mx-1 h-8 min-w-0 flex-1 rounded-md bg-transparent px-1 text-lead font-semibold outline-none hover:bg-muted/60 focus:bg-background focus:ring-1 focus:ring-ring"
          />
          <div className="flex shrink-0 items-center gap-0.5">
            <Button variant="ghost" size="icon-xs" aria-label="Monter" disabled={index === 0} onClick={() => mutations.move(chapters, index, -1)}>
              <ArrowUp />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Descendre"
              disabled={index === chapters.length - 1}
              onClick={() => mutations.move(chapters, index, 1)}
            >
              <ArrowDown />
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon-xs" aria-label="Supprimer ce chapitre" disabled={rewriting}>
                  <Trash2 />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Supprimer « {chapter.title} » ?</AlertDialogTitle>
                  <AlertDialogDescription>Le texte de ce chapitre sera définitivement supprimé.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                  <AlertDialogAction onClick={() => mutations.remove.mutate(chapter.id)}>Supprimer</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs value={view} onValueChange={setView} className="gap-0">
            <TabsList aria-label="Affichage du texte">
              <TabsTrigger value="text">Texte</TabsTrigger>
              <TabsTrigger value="preview">Aperçu</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-2">
            <span className="text-caption text-muted-foreground">{wordsLabel(chapter)}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!dirty}
              onClick={() => {
                setTitle(chapter.title);
                setContent(chapter.content ?? "");
              }}
            >
              Annuler
            </Button>
            <Button type="button" size="sm" disabled={!dirty || rewriting || mutations.update.isPending} onClick={save}>
              Enregistrer
            </Button>
          </div>
        </div>

        {view === "preview"
          ? (
            <div
              className="ebook-prose min-h-80 rounded-lg border bg-background p-4"
              dangerouslySetInnerHTML={{ __html: markupToHtml(content) }}
            />
          )
          : (
            <Textarea
              aria-label={`Texte du chapitre ${index + 1}`}
              rows={18}
              maxLength={100000}
              value={content}
              disabled={rewriting}
              onChange={(e) => setContent(e.target.value)}
              className="min-h-80 rounded-lg leading-relaxed"
            />
          )}
        <p className="text-caption text-muted-foreground">
          Mise en forme : « ## » pour un intertitre, « - » pour une liste, « &gt; » pour une citation,
          « :::encadre Titre » … « ::: » pour un encadré, **gras**, *italique*.
        </p>
      </Panel>

      <Panel icon={chapter.content ? RotateCw : PenLine} title={chapter.content ? "Regénérer ce chapitre" : "Rédiger ce chapitre"}>
        <Input
          aria-label="Consigne pour ce chapitre"
          value={instructions}
          maxLength={1000}
          placeholder="Consigne facultative, ex. : ajouter un exemple chiffré"
          onChange={(e) => setInstructions(e.target.value)}
        />
        <GenerateAction
          kind="ebook_chapter_rewrite"
          ebookId={ebookId}
          projectId={project.id}
          chapterId={chapter.id}
          input={{ ebook_id: ebookId, chapter_id: chapter.id, ...(instructions.trim() ? { instructions: instructions.trim() } : {}) }}
          label={chapter.content ? "Regénérer ce chapitre" : "Rédiger ce chapitre"}
          hint={dirty
            ? "Enregistrez ou annulez vos modifications avant de lancer."
            : chapter.content
            ? "Seul ce chapitre est réécrit ; le texte actuel est remplacé."
            : undefined}
          disabled={dirty}
        />
      </Panel>
    </div>
  );
}

export function EditorStep({ ebook, goTo }: EbookStepProps) {
  const chapters = useChapters(ebook.id);
  const mutations = useChapterMutations(ebook.id);
  const { advance, pending } = useAdvance(ebook, goTo);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const list = chapters.data ?? [];
  const index = Math.max(0, list.findIndex((c) => c.id === selectedId));
  const selected = list[index];

  function add(event: FormEvent) {
    event.preventDefault();
    if (!newTitle.trim()) return;
    mutations.add.mutate({ title: newTitle.trim() }, {
      onSuccess: (chapter) => {
        setNewTitle("");
        setSelectedId(chapter.id);
      },
      onError: (e) => toast.error(ebookErrorMessage(e)),
    });
  }

  return (
    <StepSection
      title="Éditeur"
      description="Corrigez le texte à la main, regénérez un seul chapitre, réordonnez, ajoutez ou supprimez des chapitres."
      footer={
        <Button disabled={pending || list.length === 0} onClick={() => (ebook.step >= 9 ? goTo(9) : advance({}, 9))}>
          Passer à l'export <ArrowRight data-icon="inline-end" />
        </Button>
      }
    >
      {chapters.isPending && <Skeleton className="h-80 w-full rounded-card" />}
      {list.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
          <Panel icon={FilePenLine} title="Chapitres" className="lg:sticky lg:top-4">
            <nav aria-label="Chapitres" className="-mx-1 flex gap-1 overflow-x-auto pb-1 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
              {list.map((chapter, i) => (
                <button
                  key={chapter.id}
                  type="button"
                  aria-current={chapter.id === selected?.id ? "true" : undefined}
                  onClick={() => setSelectedId(chapter.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors lg:w-full",
                    chapter.id === selected?.id ? "bg-secondary" : "hover:bg-ghost-hover",
                  )}
                >
                  <span className="w-5 shrink-0 text-caption text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className={cn("max-w-48 truncate text-body lg:max-w-none", chapter.id === selected?.id && "font-semibold")}>
                      {chapter.title}
                    </span>
                    <span className="hidden items-center gap-1 text-micro text-muted-foreground lg:flex">
                      {chapter.status === "writing" && <LoaderCircle className="size-3 animate-spin" aria-hidden />}
                      {wordsLabel(chapter)}
                    </span>
                  </span>
                </button>
              ))}
            </nav>
            <form onSubmit={add} className="flex items-center gap-1.5 rounded-lg border border-dashed p-1 pl-2">
              <Plus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <input
                aria-label="Titre du nouveau chapitre"
                placeholder="Nouveau chapitre…"
                value={newTitle}
                maxLength={200}
                onChange={(e) => setNewTitle(e.target.value)}
                className="h-7 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-body"
              />
              <Button type="submit" variant="secondary" size="xs" disabled={!newTitle.trim() || mutations.add.isPending}>
                Ajouter
              </Button>
            </form>
          </Panel>
          {selected && (
            <ChapterEditor
              key={selected.id}
              ebookId={ebook.id}
              chapter={selected}
              index={index}
              chapters={list}
              mutations={mutations}
            />
          )}
        </div>
      )}
    </StepSection>
  );
}
