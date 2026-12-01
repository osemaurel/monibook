import {
  ArrowRight,
  BookOpen,
  Briefcase,
  ChefHat,
  FileText,
  GraduationCap,
  LayoutTemplate,
  Library,
  Lightbulb,
  type LucideIcon,
  MessageSquareQuote,
  PenLine,
  Route,
  Ruler,
  Shapes,
  Type,
  UserPen,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useProfile } from "@/features/auth/use-profile";
import { useCreditCosts } from "@/features/credits/use-credits";
import { useCurrentProject } from "@/features/projects/project-context";
import type { Project } from "@/features/projects/project";
import { formatCredits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { GenerateAction, LockedNotice, Medal, OptionCard, Panel, StepSection } from "../components";
import { type EbookLength, type EbookTemplate, LENGTHS, TEMPLATES, TONES } from "../config";
import { type EbookStepProps, type StepProps, useAdvance } from "./shared";

const TEMPLATE_ICONS: Record<EbookTemplate, LucideIcon> = {
  method_guide: Route,
  step_by_step: GraduationCap,
  recipes: ChefHat,
  business_money: Briefcase,
  free: Shapes,
};

const LENGTH_ICONS: Record<EbookLength, LucideIcon> = {
  short: FileText,
  standard: BookOpen,
  complete: Library,
};

function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-lg border bg-card px-2 text-caption whitespace-nowrap", className)}>
      {children}
    </span>
  );
}

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span className="text-caption text-muted-foreground tabular-nums">
      {value.toLocaleString("fr-FR")} / {max.toLocaleString("fr-FR")}
    </span>
  );
}

function defaultSubject(project: Project): string {
  return [project.niche, project.promise].filter(Boolean).join(" — ") || project.name;
}

export function SubjectStep({ ebook, goTo }: StepProps) {
  const project = useCurrentProject();
  const locked = !!ebook?.bible;
  const [subject, setSubject] = useState(ebook?.subject ?? defaultSubject(project));
  const [template, setTemplate] = useState<EbookTemplate | null>(ebook?.template ?? null);
  const { advance, pending } = useAdvance(ebook, goTo);

  return (
    <StepSection
      title="Sujet et gabarit"
      description="Décrivez le livre en une ou deux phrases, puis choisissez sa structure : elle détermine la forme du plan proposé."
      footer={
        <Button
          disabled={locked || !subject.trim() || !template || pending}
          onClick={() => advance({ subject: subject.trim(), template }, 2)}
        >
          Valider et continuer <ArrowRight data-icon="inline-end" />
        </Button>
      }
    >
      {locked && <LockedNotice />}
      <Panel icon={Lightbulb} title="Sujet du livre" aside={<Counter value={subject.length} max={1000} />}>
        <Textarea
          id="ebook-subject"
          aria-label="Sujet du livre"
          rows={3}
          maxLength={1000}
          value={subject}
          disabled={locked}
          onChange={(e) => setSubject(e.target.value)}
        />
        <p className="text-caption text-muted-foreground">Pré-rempli avec la niche et la promesse du projet.</p>
      </Panel>
      <Panel icon={LayoutTemplate} title="Gabarit de structure">
        <div role="radiogroup" aria-label="Gabarit de structure" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(Object.keys(TEMPLATES) as EbookTemplate[]).map((value) => (
            <OptionCard
              key={value}
              name="ebook-template"
              value={value}
              checked={template === value}
              disabled={locked}
              onChange={(v) => setTemplate(v as EbookTemplate)}
              icon={TEMPLATE_ICONS[value]}
              title={TEMPLATES[value].label}
              description={TEMPLATES[value].description}
            />
          ))}
        </div>
      </Panel>
    </StepSection>
  );
}

const CUSTOM = "__custom__";

export function TitleStep({ ebook, goTo }: EbookStepProps) {
  const project = useCurrentProject();
  const proposals = Array.isArray(ebook.title_proposals) ? (ebook.title_proposals as string[]) : [];
  const initialIsProposal = !!ebook.title && proposals.includes(ebook.title);
  const [choice, setChoice] = useState(ebook.title ? (initialIsProposal ? ebook.title : CUSTOM) : "");
  const [custom, setCustom] = useState(ebook.title && !initialIsProposal ? ebook.title : "");
  const [subtitle, setSubtitle] = useState(ebook.subtitle ?? "");
  const { advance, pending } = useAdvance(ebook, goTo);
  const title = (choice === CUSTOM ? custom : choice).trim();

  return (
    <StepSection
      title="Titre"
      description="Choisissez l'une des propositions, classées de la plus forte à la plus sobre, ou écrivez votre propre titre."
      footer={
        <Button disabled={!title || pending} onClick={() => advance({ title, subtitle: subtitle.trim() || null }, 3)}>
          Valider ce titre <ArrowRight data-icon="inline-end" />
        </Button>
      }
    >
      <GenerateAction
        kind="ebook_titles"
        ebookId={ebook.id}
        projectId={project.id}
        input={{ ebook_id: ebook.id }}
        label={proposals.length > 0 ? "Proposer 5 autres titres" : "Proposer 5 titres"}
      />
      <Panel icon={Type} title="Titre retenu">
        <div role="radiogroup" aria-label="Titre retenu" className="flex flex-col gap-2">
          {proposals.map((proposal, index) => (
            <OptionCard
              key={proposal}
              name="ebook-title"
              value={proposal}
              checked={choice === proposal}
              onChange={() => setChoice(proposal)}
              leading={<Medal rank={index + 1} />}
              title={proposal}
            />
          ))}
          <OptionCard
            name="ebook-title"
            value={CUSTOM}
            checked={choice === CUSTOM}
            onChange={() => setChoice(CUSTOM)}
            icon={PenLine}
            title="Écrire mon propre titre"
            extra={
              <Input
                aria-label="Votre titre"
                className="mt-2"
                value={custom}
                maxLength={200}
                placeholder="Votre titre"
                onFocus={() => setChoice(CUSTOM)}
                onChange={(e) => setCustom(e.target.value)}
              />
            }
          />
        </div>
      </Panel>
      <Panel icon={MessageSquareQuote} title="Sous-titre (facultatif)">
        <Input
          id="ebook-subtitle"
          aria-label="Sous-titre"
          value={subtitle}
          maxLength={300}
          placeholder="Une phrase qui précise la promesse du titre"
          onChange={(e) => setSubtitle(e.target.value)}
        />
      </Panel>
    </StepSection>
  );
}

export function SummaryStep({ ebook, goTo }: EbookStepProps) {
  const project = useCurrentProject();
  const locked = !!ebook.bible;
  const [text, setText] = useState(ebook.summary ?? "");
  const { advance, pending } = useAdvance(ebook, goTo);

  // A new proposal from the server replaces the text being edited.
  useEffect(() => setText(ebook.summary ?? ""), [ebook.summary]);

  return (
    <StepSection
      title="Résumé"
      description="Le résumé présente le livre et sert de base à tout le reste. Modifiez-le librement avant de le valider."
      footer={
        <Button disabled={locked || !text.trim() || pending} onClick={() => advance({ summary: text.trim() }, 4)}>
          Valider le résumé <ArrowRight data-icon="inline-end" />
        </Button>
      }
    >
      {locked ? <LockedNotice /> : (
        <GenerateAction
          kind="ebook_summary"
          ebookId={ebook.id}
          projectId={project.id}
          input={{ ebook_id: ebook.id }}
          label={ebook.summary ? "Proposer un autre résumé" : "Proposer un résumé"}
          hint={ebook.summary ? "Une nouvelle proposition remplace le texte ci-dessous." : undefined}
        />
      )}
      <Panel icon={FileText} title="Résumé" aside={<Counter value={text.length} max={5000} />}>
        <Textarea
          id="ebook-summary"
          aria-label="Résumé"
          rows={10}
          maxLength={5000}
          value={text}
          readOnly={locked}
          placeholder="Le résumé apparaîtra ici. Vous pouvez aussi l'écrire vous-même."
          onChange={(e) => setText(e.target.value)}
        />
      </Panel>
    </StepSection>
  );
}

const OTHER_TONE = "__other__";

export function FramingStep({ ebook, goTo }: EbookStepProps) {
  const profile = useProfile();
  const costs = useCreditCosts();
  const locked = !!ebook.bible;
  const [length, setLength] = useState<EbookLength | null>(ebook.length);
  const knownTone = !!ebook.tone && TONES.includes(ebook.tone);
  const [tone, setTone] = useState(ebook.tone ? (knownTone ? ebook.tone : OTHER_TONE) : TONES[0]);
  const [customTone, setCustomTone] = useState(ebook.tone && !knownTone ? ebook.tone : "");
  const [instructions, setInstructions] = useState(ebook.instructions ?? "");
  const [author, setAuthor] = useState(ebook.author_name ?? "");
  const { advance, pending } = useAdvance(ebook, goTo);

  useEffect(() => {
    if (!author && profile.data?.display_name) setAuthor(profile.data.display_name);
  }, [profile.data?.display_name, author]);

  const finalTone = (tone === OTHER_TONE ? customTone : tone).trim();

  return (
    <StepSection
      title="Cadrage"
      description="Longueur, ton et consignes guideront le plan puis la rédaction. Le coût de la rédaction dépend de la longueur."
      footer={
        <Button
          disabled={!length || !finalTone || !author.trim() || pending}
          onClick={() =>
            advance(
              locked
                ? { author_name: author.trim() }
                : { length, tone: finalTone, instructions: instructions.trim() || null, author_name: author.trim() },
              5,
            )}
        >
          Valider le cadrage <ArrowRight data-icon="inline-end" />
        </Button>
      }
    >
      {locked && <LockedNotice />}
      <Panel icon={Ruler} title="Longueur">
        <div role="radiogroup" aria-label="Longueur" className="grid grid-cols-1 gap-2">
          {(Object.keys(LENGTHS) as EbookLength[]).map((value) => {
            const l = LENGTHS[value];
            const cost = costs.data?.[l.writeKind];
            return (
              <OptionCard
                key={value}
                name="ebook-length"
                value={value}
                checked={length === value}
                disabled={locked}
                onChange={(v) => setLength(v as EbookLength)}
                icon={LENGTH_ICONS[value]}
                title={l.label}
                description={l.pages}
                extra={
                  <span className="mt-2 flex flex-wrap gap-1">
                    <Chip>{l.chapters[0]} à {l.chapters[1]} chapitres</Chip>
                    {cost !== undefined && <Chip className="font-medium">Rédaction : {formatCredits(cost)}</Chip>}
                  </span>
                }
              />
            );
          })}
        </div>
      </Panel>
      <Panel icon={MessageSquareQuote} title="Ton">
        <div role="radiogroup" aria-label="Ton" className="flex flex-wrap gap-2">
          {[...TONES, OTHER_TONE].map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tone === t}
              disabled={locked}
              onClick={() => setTone(t)}
              className={cn(
                "inline-flex h-8 items-center rounded-full px-3 text-body transition-colors disabled:opacity-60",
                tone === t
                  ? "bg-brand-solid text-brand-solid-foreground"
                  : "bg-background text-foreground shadow-affordance-raised hover:bg-secondary",
              )}
            >
              {t === OTHER_TONE ? "Autre ton…" : t}
            </button>
          ))}
        </div>
        {tone === OTHER_TONE && (
          <Input
            aria-label="Ton souhaité"
            value={customTone}
            maxLength={200}
            disabled={locked}
            placeholder="Décrivez le ton souhaité"
            onChange={(e) => setCustomTone(e.target.value)}
          />
        )}
      </Panel>
      <Panel icon={PenLine} title="Consignes personnalisées (facultatif)" aside={<Counter value={instructions.length} max={3000} />}>
        <Textarea
          id="ebook-instructions"
          aria-label="Consignes personnalisées"
          rows={4}
          maxLength={3000}
          disabled={locked}
          value={instructions}
          placeholder="Ex. : citer des exemples d'Afrique de l'Ouest, éviter le jargon, ajouter un exercice par chapitre…"
          onChange={(e) => setInstructions(e.target.value)}
        />
      </Panel>
      <Panel icon={UserPen} title="Nom de l'auteur">
        <Input
          id="ebook-author"
          aria-label="Nom de l'auteur"
          value={author}
          maxLength={120}
          onChange={(e) => setAuthor(e.target.value)}
        />
        <p className="text-caption text-muted-foreground">Il apparaît sur la couverture et la page de titre.</p>
      </Panel>
    </StepSection>
  );
}
