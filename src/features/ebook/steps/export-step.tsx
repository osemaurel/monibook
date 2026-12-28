import { FileDown, FileText, Printer, Type } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCurrentProject } from "@/features/projects/project-context";
import { formatInteger } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useChapters } from "../api";
import { CoverArt, OptionCard, Panel, StepSection } from "../components";
import { EXPORT_TEMPLATES, type ExportTemplate } from "../config";
import { downloadText, ebookToText, fileSlug } from "../export-text";
import type { PrintableBook } from "../pdf/build-html";
import { fileToDataUrl, openPrintWindow } from "../pdf/open-print";
import { type EbookStepProps, useAdvance } from "./shared";

const SAMPLE_FONTS: Record<ExportTemplate, string> = {
  classic: "font-serif",
  modern: "font-sans font-extrabold",
  elegant: "font-serif italic font-light",
};

export function ExportStep({ ebook, goTo }: EbookStepProps) {
  const project = useCurrentProject();
  const chapters = useChapters(ebook.id);
  const { update } = useAdvance(ebook, goTo);
  const template = (ebook.export_template as ExportTemplate) ?? "classic";
  const list = chapters.data ?? [];
  const words = list.reduce((sum, c) => sum + c.word_count, 0);
  const author = ebook.author_name ?? "";
  const title = ebook.title ?? project.name;

  async function loadBook(): Promise<PrintableBook> {
    let coverDataUrl: string | null = null;
    if (ebook.cover_path) {
      const { data } = await supabase.storage.from("assets").createSignedUrl(ebook.cover_path, 600);
      if (data) coverDataUrl = await fileToDataUrl(data.signedUrl);
    }
    return {
      title,
      subtitle: ebook.subtitle,
      author,
      language: project.language,
      coverDataUrl,
      chapters: list.map((c) => ({ title: c.title, content: c.content })),
    };
  }

  function exportPdf() {
    if (!openPrintWindow(loadBook, template)) {
      toast.error("Votre navigateur a bloqué l'ouverture de l'onglet. Autorisez les fenêtres pour Monibook.");
    }
  }

  function exportText() {
    downloadText(
      `${fileSlug(title)}.txt`,
      ebookToText({ title, subtitle: ebook.subtitle, author, chapters: list }),
    );
  }

  return (
    <StepSection
      title="Export"
      description="Le PDF est mis en page dans un nouvel onglet, avec page de titre, sommaire cliquable, en-têtes et numéros de page."
    >
      <div className="grid grid-cols-1 gap-4 overflow-hidden rounded-card border bg-card shadow-card md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col items-center justify-center gap-4 bg-muted/60 p-6">
          {ebook.cover_path
            ? <CoverArt path={ebook.cover_path} title={title} subtitle={ebook.subtitle} author={author} className="w-44 text-[14px] shadow-raised" />
            : (
              <div className="flex aspect-[148/210] w-44 flex-col justify-between rounded-md border bg-background p-4 shadow-raised">
                <p className="text-body leading-tight font-bold">{title}</p>
                <p className="text-micro tracking-wider text-muted-foreground uppercase">{author}</p>
              </div>
            )}
          <div className="flex w-full max-w-56 items-center gap-2 rounded-lg border border-border/60 bg-card p-1 text-caption">
            <span className="flex flex-1 flex-col items-center px-1.5 py-0.5">
              <span className="text-body font-semibold tabular-nums">{list.length}</span>
              <span className="text-muted-foreground">chapitres</span>
            </span>
            <span className="w-px self-stretch bg-border/60" />
            <span className="flex flex-1 flex-col items-center px-1.5 py-0.5">
              <span className="text-body font-semibold tabular-nums">{formatInteger(words)}</span>
              <span className="text-muted-foreground">mots</span>
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-4 p-3 md:py-4 md:pr-4">
          <div className="flex items-center gap-2 text-body text-muted-foreground">
            <Type className="size-4" aria-hidden /> Gabarit typographique
          </div>
          <div role="radiogroup" aria-label="Gabarit typographique" className="flex flex-col gap-2">
            {(Object.keys(EXPORT_TEMPLATES) as ExportTemplate[]).map((value) => (
              <OptionCard
                key={value}
                name="export-template"
                value={value}
                checked={template === value}
                onChange={() => update({ export_template: value })}
                leading={
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-lg", SAMPLE_FONTS[value])} aria-hidden>
                    Aa
                  </span>
                }
                title={EXPORT_TEMPLATES[value].label}
                description={EXPORT_TEMPLATES[value].description}
              />
            ))}
          </div>
          <Panel icon={Printer} title="Télécharger" className="bg-muted/40">
            {/* Stretched only side by side: in a column, flex-1 lets Safari squash a button to its text. */}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button size="lg" className="w-full sm:w-auto sm:flex-1" disabled={list.length === 0} onClick={exportPdf}>
                <FileDown data-icon="inline-start" /> Créer le PDF
              </Button>
              <Button size="lg" variant="secondary" className="w-full sm:w-auto sm:flex-1" disabled={list.length === 0} onClick={exportText}>
                <FileText data-icon="inline-start" /> Texte (.txt)
              </Button>
            </div>
            <p className="text-caption text-muted-foreground">
              Dans l'onglet qui s'ouvre, choisissez « Enregistrer au format PDF » comme imprimante. Aucun filigrane.
            </p>
          </Panel>
        </div>
      </div>
    </StepSection>
  );
}
