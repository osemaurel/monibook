import { useSearchParams } from "react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentProject } from "@/features/projects/project-context";
import { scrollPageToTop } from "@/lib/scroll";
import { useEbook } from "./api";
import { BookAside, EbookStepper } from "./components";
import { STEPS } from "./config";
import { FramingStep, SubjectStep, SummaryStep, TitleStep } from "./steps/basics";
import { EditorStep } from "./steps/editor-step";
import { ExportStep } from "./steps/export-step";
import { OutlineStep } from "./steps/outline-step";
import { CoverStep, WritingStep } from "./steps/writing-cover-steps";

export function EbookPage() {
  const project = useCurrentProject();
  const ebook = useEbook(project.id);
  const [params, setParams] = useSearchParams();

  if (ebook.isPending) return <Skeleton className="h-64 w-full rounded-card" />;
  if (ebook.isError) return <p className="text-body text-destructive">L'ebook n'a pas pu être chargé.</p>;

  const data = ebook.data;
  // The step lives in the database; the URL only says which validated step is being viewed.
  const reached = data?.step ?? 1;
  const requested = Number(params.get("etape"));
  const current = requested >= 1 && requested <= reached ? requested : reached;

  function goTo(step: number) {
    setParams({ etape: String(step) });
    scrollPageToTop();
  }

  const steps = data
    ? [
      <SubjectStep key={1} ebook={data} goTo={goTo} />,
      <TitleStep key={2} ebook={data} goTo={goTo} />,
      <SummaryStep key={3} ebook={data} goTo={goTo} />,
      <FramingStep key={4} ebook={data} goTo={goTo} />,
      <OutlineStep key={5} ebook={data} goTo={goTo} />,
      <WritingStep key={6} ebook={data} goTo={goTo} />,
      <CoverStep key={7} ebook={data} goTo={goTo} />,
      <EditorStep key={8} ebook={data} goTo={goTo} />,
      <ExportStep key={9} ebook={data} goTo={goTo} />,
    ]
    : [<SubjectStep key={1} ebook={null} goTo={goTo} />];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">Ebook</h1>
      <div className="-mt-4 flex flex-col">
        <EbookStepper reached={reached} current={current} onSelect={goTo} />
        <div className="flex items-center gap-3 pt-3">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className="h-full rounded-full bg-brand-solid transition-[width]" style={{ width: `${(reached / STEPS.length) * 100}%` }} />
          </div>
          <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
            Étape {current} sur {STEPS.length}
          </span>
        </div>
      </div>
      {/* The editor and the export need the whole width; the other steps show the book beside them. */}
      {current >= 8
        ? steps[current - 1]
        : (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_260px] xl:items-start">
            <div className="min-w-0">{steps[current - 1]}</div>
            <div className="hidden xl:block"><BookAside ebook={data} projectName={project.name} /></div>
          </div>
        )}
    </div>
  );
}
