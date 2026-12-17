import { ArrowLeft, ArrowRight, Compass, CornerDownLeft, ImageIcon, Pencil, Plus, X } from "lucide-react";
import { type ChangeEvent, type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { BrandLogo } from "@/components/brand-mark";
import { HOME_PALETTE } from "@/components/home-look";
import { useUserId } from "@/features/auth/auth-provider";
import { usePublishedNiches } from "@/features/niches/api";
import { useModuleSwitches } from "@/features/settings/public-settings";
import { useImposeTheme } from "@/lib/forced-theme";
import { formatFcfa } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ACCEPTED_COVER_TYPES, MAX_COVER_INPUT_BYTES } from "../cover";
import { MAX_BENEFITS } from "../offer";
import { LANGUAGE_LABELS, type ProjectLanguage } from "../project";
import { ProjectCover } from "../project-cover";
import { useSaveProject } from "../use-projects";
import {
  type Answers,
  applyNiche,
  draftKey,
  EMPTY_ANSWERS,
  firstInvalidStep,
  hasContent,
  isAnswered,
  newBenefitError,
  parseDraft,
  parsePrice,
  QUESTION_COUNT,
  REQUIRED_STEPS,
  STEP_IDS,
  type StepId,
  stepError,
  textLimit,
  toProjectFields,
  typeNiche,
} from "./steps";

/** The glow of the home page hero, rising from the bottom of the screen. */
const FLOW_GLOW = [
  "radial-gradient(40% 60% at 12% 100%, rgba(216,203,134,.5), rgba(216,203,134,0))",
  "radial-gradient(38% 58% at 38% 100%, rgba(255,136,30,.32), rgba(255,136,30,0))",
  "radial-gradient(40% 62% at 66% 100%, rgba(158,150,255,.48), rgba(158,150,255,0))",
  "radial-gradient(36% 56% at 92% 100%, rgba(191,217,245,.7), rgba(191,217,245,0))",
].join(", ");

const FIELD =
  "w-full rounded-2xl bg-white px-5 text-[18px] text-[#181229] shadow-[0_0_0_1px_rgba(37,23,42,0.1),0_6px_22px_rgba(37,23,42,0.06)] outline-none transition-shadow placeholder:text-[#A59DA8] focus:shadow-[0_0_0_2px_#8E88F0,0_6px_22px_rgba(37,23,42,0.08)] sm:text-[20px]";
const PRIMARY =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-[16px] font-medium transition-[background-color,transform] outline-none focus-visible:ring-2 focus-visible:ring-[#8E88F0] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF4] motion-safe:active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";
const INK = "bg-[#181229] text-white hover:bg-[#2E2650]";
const PLAIN = "bg-white text-[#181229] shadow-[inset_0_0_0_1px_rgba(37,23,42,0.15)] hover:bg-[#F7F1F0]";
const LINK =
  "inline-flex items-center gap-1.5 rounded-lg text-[15px] text-[#6E6573] transition-colors outline-none hover:text-[#181229] focus-visible:ring-2 focus-visible:ring-[#8E88F0]";

const STEP_LABELS: Record<Exclude<StepId, "recap">, string> = {
  name: "Nom",
  niche: "Niche",
  audience: "Public visé",
  promise: "Promesse",
  angle: "Angle",
  benefits: "Bénéfices",
  price: "Prix envisagé",
  language: "Langue",
  callToAction: "Appel à l'action",
  guarantee: "Garantie",
  cover: "Couverture",
};

/** How the niche notice names what a catalogue niche filled in. */
const FILLED_LABELS: Partial<Record<StepId, string>> = {
  audience: "le public visé",
  promise: "la promesse",
  angle: "l'angle",
  price: "le prix envisagé",
};

function readDraft(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeDraft(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Private browsing or full storage: the flow still works, only without its draft.
  }
}

function listOf(words: string[]): string {
  return words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} et ${words[words.length - 1]}`;
}

/**
 * Creating a project, one question per screen in the look of the home page. Only the name is required;
 * the answers are kept as a draft in this browser and the project is created on the server at the end.
 */
export function NewProjectFlow() {
  useImposeTheme("light");
  const navigate = useNavigate();
  const storageKey = draftKey(useUserId());
  const save = useSaveProject();

  const [initial] = useState(() => parseDraft(readDraft(storageKey)));
  const [answers, setAnswers] = useState<Answers>(initial?.answers ?? EMPTY_ANSWERS);
  const [step, setStep] = useState<StepId>(initial?.step ?? "name");
  const [resumed, setResumed] = useState(initial !== null);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [fromRecap, setFromRecap] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [coverFailedFor, setCoverFailedFor] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);

  const index = STEP_IDS.indexOf(step);

  useEffect(() => {
    if (coverFailedFor) return;
    writeDraft(storageKey, hasContent(answers) ? JSON.stringify({ answers, step }) : null);
  }, [answers, step, storageKey, coverFailedFor]);

  // Entrée moves on from anywhere on a question, not only from its field (the recap waits for its button).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Enter" || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, button, a, label, [role=radio]")) return;
      const form = stage.current?.querySelector("form");
      if (!form) return;
      event.preventDefault();
      form.requestSubmit();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Each screen starts on its field, or on its title when it has none.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      stage.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);

  function update(patch: Partial<Answers>) {
    setAnswers((current) => ({ ...current, ...patch }));
    setError(null);
  }

  function go(to: StepId, dir: 1 | -1) {
    setError(null);
    setResumed(false);
    setDirection(dir);
    setStep(to);
  }

  function next(from: Answers = answers) {
    const problem = stepError(step, from);
    if (problem) return setError(problem);
    if (fromRecap) {
      setFromRecap(false);
      return go("recap", 1);
    }
    go(STEP_IDS[Math.min(index + 1, STEP_IDS.length - 1)], 1);
  }

  function back() {
    if (fromRecap) {
      setFromRecap(false);
      return go("recap", 1);
    }
    if (index > 0) go(STEP_IDS[index - 1], -1);
  }

  function edit(to: StepId) {
    setFromRecap(true);
    go(to, -1);
  }

  function restart() {
    setAnswers(EMPTY_ANSWERS);
    setCover(null);
    setFromRecap(false);
    writeDraft(storageKey, null);
    go("name", -1);
  }

  function create() {
    const invalid = firstInvalidStep(answers);
    if (invalid) {
      edit(invalid);
      return setError(stepError(invalid, answers));
    }
    save.mutate(
      { fields: toProjectFields(answers), cover: cover ? { type: "replace", file: cover } : { type: "keep" } },
      {
        onSuccess: ({ projectId, coverFailed }) => {
          writeDraft(storageKey, null);
          if (coverFailed) setCoverFailedFor(projectId);
          else navigate(`/projets/${projectId}`, { replace: true });
        },
      },
    );
  }

  const question = step === "recap" ? null : index + 1;
  const props = { answers, update, error, next, optional: !REQUIRED_STEPS.has(step), number: question ?? QUESTION_COUNT };

  return (
    <main
      style={HOME_PALETTE}
      className="relative isolate flex min-h-dvh flex-col overflow-x-clip bg-[#FFFBF4] text-[#181229] tracking-[-0.03em]"
    >
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 h-[45vh] opacity-80 blur-2xl" style={{ background: FLOW_GLOW }} />

      <div
        role="progressbar"
        aria-label="Progression"
        aria-valuemin={0}
        aria-valuemax={QUESTION_COUNT}
        aria-valuenow={Math.min(index, QUESTION_COUNT)}
        className="h-1 w-full bg-[rgba(37,23,42,0.06)]"
      >
        <div className="h-full rounded-r-full bg-[#8E88F0] transition-[width] duration-500 ease-out" style={{ width: `${(Math.min(index, QUESTION_COUNT) / QUESTION_COUNT) * 100}%` }} />
      </div>

      <header className="flex h-16 shrink-0 items-center justify-between px-4 sm:px-6">
        <BrandLogo className="text-[18px]" />
        <button type="button" onClick={() => navigate("/projets")} className={cn(LINK, "h-10 px-2")}>
          <X className="size-4" aria-hidden /> Quitter
        </button>
      </header>

      <div className="flex flex-1 flex-col px-5 pb-10 sm:px-8">
        <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col justify-start pt-[6vh] sm:justify-center sm:pt-0 sm:pb-[8vh]">
          {resumed && (
            <p className="mb-8 flex flex-wrap items-center gap-x-3 gap-y-1 self-start rounded-full bg-white/80 px-4 py-2 text-[14px] text-[#6E6573] shadow-[0_0_0_1px_rgba(37,23,42,0.08)]">
              Nous avons repris votre brouillon.
              <button type="button" onClick={restart} className="font-medium text-[#181229] underline-offset-4 hover:underline">
                Recommencer
              </button>
            </p>
          )}

          <div
            ref={stage}
            key={step}
            className={cn(
              "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300",
              direction === 1 ? "motion-safe:slide-in-from-bottom-6" : "motion-safe:slide-in-from-top-6",
            )}
          >
            {step === "name" && (
              <TextQuestion
                {...props}
                field="name"
                title="Comment s'appelle votre produit ?"
                hint="Un nom de travail suffit, vous pourrez le changer."
                placeholder="Ex. : Le guide des plats express"
              />
            )}
            {step === "niche" && <NicheQuestion {...props} />}
            {step === "audience" && (
              <TextQuestion
                {...props}
                field="audience"
                long
                title="À qui s'adresse-t-il ?"
                hint="Décrivez la personne qui va l'acheter."
                placeholder="Ex. : des actifs pressés qui veulent bien manger sans y passer des heures"
              />
            )}
            {step === "promise" && (
              <TextQuestion
                {...props}
                field="promise"
                long
                title="Quel résultat promettez-vous ?"
                hint="Ce que l'acheteur obtiendra, concrètement."
                placeholder="Ex. : 30 plats prêts en 20 minutes"
              />
            )}
            {step === "angle" && (
              <TextQuestion
                {...props}
                field="angle"
                long
                title="Qu'est-ce qui le rend différent ?"
                hint="Votre angle : la raison de vous choisir plutôt qu'un autre."
                placeholder="Ex. : des recettes avec les produits du marché"
              />
            )}
            {step === "benefits" && <BenefitsQuestion {...props} />}
            {step === "price" && <PriceQuestion {...props} />}
            {step === "language" && <LanguageQuestion {...props} />}
            {step === "callToAction" && (
              <TextQuestion
                {...props}
                field="callToAction"
                title="Que voulez-vous que l'acheteur fasse ?"
                hint="Votre appel à l'action, repris sur vos visuels et vos textes."
                placeholder="Ex. : Je commande maintenant"
              />
            )}
            {step === "guarantee" && (
              <TextQuestion
                {...props}
                field="guarantee"
                title="Offrez-vous une garantie ?"
                hint="Elle rassure l'acheteur au moment de payer."
                placeholder="Ex. : Satisfait ou remboursé pendant 7 jours"
              />
            )}
            {step === "cover" && <CoverQuestion {...props} cover={cover} setCover={setCover} />}
            {step === "recap" && (
              <Recap
                answers={answers}
                cover={cover}
                edit={edit}
                create={create}
                pending={save.isPending}
                failed={save.isError}
                coverFailedFor={coverFailedFor}
                openProject={(id) => navigate(`/projets/${id}`, { replace: true })}
              />
            )}
          </div>

          {index > 0 && !coverFailedFor && (
            <button type="button" onClick={back} className={cn(LINK, "mt-10 self-start")}>
              <ArrowLeft className="size-4" aria-hidden /> {fromRecap ? "Revenir au récapitulatif" : "Question précédente"}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

interface QuestionProps {
  answers: Answers;
  update(patch: Partial<Answers>): void;
  error: string | null;
  next(from?: Answers): void;
  optional: boolean;
  number: number;
}

function Question({ number, optional, title, hint, htmlFor, children }: {
  number: number;
  optional: boolean;
  title: string;
  hint: ReactNode;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-[14px] font-medium text-[#5B54D6]">
          Question {number} sur {QUESTION_COUNT}
          {optional && <span className="rounded-full bg-[#F0EFFF] px-2 py-0.5 text-[12px]">Facultatif</span>}
        </p>
        <h1
          tabIndex={htmlFor ? undefined : -1}
          data-autofocus={htmlFor ? undefined : ""}
          className="text-[28px] leading-[1.12] font-semibold tracking-[-0.05em] text-balance outline-none sm:text-[44px] sm:leading-[1.08]"
        >
          {htmlFor ? <label htmlFor={htmlFor}>{title}</label> : title}
        </h1>
        <p className="text-[16px] leading-[1.5] text-[#6E6573] sm:text-[18px]">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function ErrorLine({ error, id }: { error: string | null; id?: string }) {
  if (!error) return null;
  return <p id={id} role="alert" className="text-[15px] text-[#D93036]">{error}</p>;
}

/** « Suivant » once answered; « Passer » while an optional question is empty. */
function Actions({ answered, optional, label }: { answered: boolean; optional: boolean; label?: string }) {
  const skip = optional && !answered;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <button type="submit" className={cn(PRIMARY, skip ? PLAIN : INK, "w-full sm:w-auto")}>
        {label ?? (skip ? "Passer" : "Suivant")} <ArrowRight className="size-4" aria-hidden />
      </button>
      <span className="hidden items-center gap-1.5 text-[14px] text-[#6E6573] sm:inline-flex">
        ou appuyez sur
        <kbd className="inline-flex items-center gap-1 rounded-md bg-white px-1.5 py-0.5 font-sans text-[13px] text-[#181229] shadow-[0_0_0_1px_rgba(37,23,42,0.12)]">
          Entrée <CornerDownLeft className="size-3" aria-hidden />
        </kbd>
      </span>
    </div>
  );
}

function submitWith(next: () => void) {
  return (event: FormEvent) => {
    event.preventDefault();
    next();
  };
}

type TextField = "name" | "audience" | "promise" | "angle" | "callToAction" | "guarantee";

function TextQuestion({ answers, update, error, next, optional, number, field, long, title, hint, placeholder }: QuestionProps & {
  field: TextField;
  long?: boolean;
  title: string;
  hint: string;
  placeholder: string;
}) {
  const id = `question-${field}`;
  const common = {
    id,
    "data-autofocus": "",
    value: answers[field],
    maxLength: textLimit(field) + 50,
    placeholder,
    "aria-invalid": !!error,
    "aria-describedby": error ? `${id}-error` : undefined,
    autoComplete: "off",
  };
  return (
    <form onSubmit={submitWith(() => next())} noValidate>
      <Question number={number} optional={optional} title={title} hint={hint} htmlFor={id}>
        {long ? (
          <textarea
            {...common}
            rows={3}
            onChange={(e) => update({ [field]: e.target.value })}
            // Entrée moves on, as everywhere in the flow; Maj + Entrée goes to the line.
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            className={cn(FIELD, "field-sizing-content max-h-[40vh] min-h-[120px] resize-none py-4 leading-[1.45]")}
          />
        ) : (
          <input {...common} type="text" onChange={(e) => update({ [field]: e.target.value })} className={cn(FIELD, "h-14 sm:h-16")} />
        )}
        <ErrorLine error={error} id={`${id}-error`} />
        <Actions answered={answers[field].trim() !== ""} optional={optional} />
      </Question>
    </form>
  );
}

function NicheQuestion({ answers, update, error, next, optional, number }: QuestionProps) {
  const switches = useModuleSwitches();
  const niches = usePublishedNiches();
  const catalogue = switches.niches ? (niches.data ?? []).slice(0, 8) : [];
  const chosen = catalogue.find((niche) => niche.id === answers.nicheId) ?? null;
  const [filled, setFilled] = useState<string[] | null>(null);

  return (
    <form onSubmit={submitWith(() => next())} noValidate>
      <Question
        number={number}
        optional={optional}
        title="Dans quelle niche se place-t-il ?"
        hint="Le thème de votre produit et le marché qu'il vise."
        htmlFor="question-niche"
      >
        <input
          id="question-niche"
          data-autofocus=""
          type="text"
          autoComplete="off"
          value={answers.niche}
          maxLength={textLimit("niche") + 50}
          placeholder="Ex. : cuisine rapide pour étudiants"
          aria-invalid={!!error}
          onChange={(e) => {
            update(typeNiche(answers, e.target.value, chosen?.name ?? null));
            setFilled(null);
          }}
          className={cn(FIELD, "h-14 sm:h-16")}
        />
        {catalogue.length > 0 && (
          <div className="flex flex-col gap-3">
            <p className="text-[15px] text-[#6E6573]">Ou partez d'une niche de notre catalogue :</p>
            <div className="flex flex-wrap gap-2">
              {catalogue.map((niche) => {
                const selected = niche.id === answers.nicheId;
                return (
                  <button
                    key={niche.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={(event) => {
                      const result = applyNiche(answers, niche);
                      update(result.answers);
                      setFilled(result.filled.map((step) => FILLED_LABELS[step]).filter((label): label is string => !!label));
                      // Entrée then moves on, instead of choosing the same niche again.
                      event.currentTarget.form?.querySelector<HTMLElement>("button[type=submit]")?.focus();
                    }}
                    className={cn(
                      "inline-flex h-10 items-center gap-2 rounded-full px-4 text-[15px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#8E88F0]",
                      selected ? "bg-[#181229] text-white" : "bg-white text-[#181229] shadow-[0_0_0_1px_rgba(37,23,42,0.1)] hover:bg-[#F7F1F0]",
                    )}
                  >
                    <Compass className="size-4" aria-hidden /> {niche.name}
                  </button>
                );
              })}
            </div>
            {chosen && filled && filled.length > 0 && (
              <p role="status" className="rounded-2xl bg-[#F0EFFF] px-4 py-3 text-[15px] leading-[1.45] text-[#3F3A8F]">
                Nous avons repris {listOf(filled)} de cette niche. Vous les retrouverez dans les questions suivantes.
              </p>
            )}
          </div>
        )}
        <ErrorLine error={error} />
        <Actions answered={answers.niche.trim() !== ""} optional={optional} />
      </Question>
    </form>
  );
}

function BenefitsQuestion({ answers, update, error, next, optional, number }: QuestionProps) {
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const full = answers.benefits.length >= MAX_BENEFITS;

  /** Adds the benefit being typed; returns the list, or null when it cannot be added. */
  function add(): string[] | null {
    const text = draft.trim();
    if (text === "") return answers.benefits;
    const issue = newBenefitError(text, answers.benefits);
    if (issue) {
      setProblem(issue);
      return null;
    }
    const benefits = [...answers.benefits, text];
    update({ benefits });
    setDraft("");
    setProblem(null);
    return benefits;
  }

  return (
    <form
      onSubmit={submitWith(() => {
        const benefits = add();
        if (benefits) next({ ...answers, benefits });
      })}
      noValidate
    >
      <Question
        number={number}
        optional={optional}
        title="Quels bénéfices apporte-t-il ?"
        hint={`Ajoutez-les un par un, ${MAX_BENEFITS} au maximum. Vos visuels et vos textes de vente les reprendront.`}
        htmlFor="question-benefits"
      >
        {answers.benefits.length > 0 && (
          <ol className="flex flex-col gap-2">
            {answers.benefits.map((benefit, i) => (
              <li key={`${i}-${benefit}`} className="flex items-center gap-3 rounded-2xl bg-white py-2 pr-2 pl-4 text-[17px] shadow-[0_0_0_1px_rgba(37,23,42,0.08)]">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#F0EFFF] text-[13px] font-semibold text-[#5B54D6]">{i + 1}</span>
                <span className="min-w-0 flex-1 break-words">{benefit}</span>
                <button
                  type="button"
                  aria-label={`Retirer « ${benefit} »`}
                  onClick={() => update({ benefits: answers.benefits.filter((_, j) => j !== i) })}
                  className="grid size-9 shrink-0 place-items-center rounded-xl text-[#6E6573] transition-colors hover:bg-[#F7F1F0] hover:text-[#181229]"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ol>
        )}
        {!full && (
          <div className="flex gap-2">
            <input
              id="question-benefits"
              data-autofocus=""
              type="text"
              autoComplete="off"
              value={draft}
              placeholder={answers.benefits.length === 0 ? "Ex. : des repas prêts en 15 minutes" : "Un autre bénéfice"}
              onChange={(e) => {
                setDraft(e.target.value);
                setProblem(null);
              }}
              onKeyDown={(e) => {
                // Entrée adds what is typed; on an empty field it moves on.
                if (e.key === "Enter" && draft.trim() !== "" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  add();
                }
              }}
              className={cn(FIELD, "h-14 min-w-0 flex-1 sm:h-16")}
            />
            <button type="button" onClick={add} disabled={draft.trim() === ""} className={cn(PRIMARY, PLAIN, "h-14 shrink-0 px-4 sm:h-16 sm:px-5")}>
              <Plus className="size-4" aria-hidden /> <span className="hidden sm:inline">Ajouter</span>
              <span className="sr-only sm:hidden">Ajouter</span>
            </button>
          </div>
        )}
        {full && <p className="text-[15px] text-[#6E6573]">Vous avez ajouté {MAX_BENEFITS} bénéfices, le maximum.</p>}
        <ErrorLine error={problem ?? error} />
        <Actions answered={answers.benefits.length > 0 || draft.trim() !== ""} optional={optional} />
      </Question>
    </form>
  );
}

function PriceQuestion({ answers, update, error, next, optional, number }: QuestionProps) {
  const price = parsePrice(answers.price);
  return (
    <form onSubmit={submitWith(() => next())} noValidate>
      <Question
        number={number}
        optional={optional}
        title="À quel prix pensez-vous le vendre ?"
        hint="En FCFA, sans décimale. Une estimation suffit."
        htmlFor="question-price"
      >
        <div className="relative">
          <input
            id="question-price"
            data-autofocus=""
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={answers.price}
            placeholder="Ex. : 5000"
            aria-invalid={!!error}
            onChange={(e) => update({ price: e.target.value })}
            className={cn(FIELD, "h-14 pr-20 sm:h-16")}
          />
          <span className="pointer-events-none absolute top-1/2 right-5 -translate-y-1/2 text-[16px] font-medium text-[#6E6573]">FCFA</span>
        </div>
        {!error && price !== null && price > 0 && <p className="text-[15px] text-[#6E6573]">Soit {formatFcfa(price)}</p>}
        <ErrorLine error={error} />
        <Actions answered={answers.price.trim() !== ""} optional={optional} />
      </Question>
    </form>
  );
}

const LANGUAGE_KEYS: { key: string; language: ProjectLanguage }[] = [
  { key: "A", language: "fr" },
  { key: "B", language: "en" },
];

function LanguageQuestion({ answers, update, next, number }: QuestionProps) {
  const timer = useRef<number>(undefined);

  function choose(language: ProjectLanguage) {
    const chosen = { ...answers, language };
    update({ language });
    window.clearTimeout(timer.current);
    // A short pause so the choice is seen before moving on.
    timer.current = window.setTimeout(() => next(chosen), 320);
  }

  // The keys A and B choose, as the letters on the cards say.
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const match = LANGUAGE_KEYS.find(({ key }) => key === event.key.toUpperCase());
      if (match) chooseRef.current(match.language);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer.current);
    };
  }, []);

  return (
    <form onSubmit={submitWith(() => next())} noValidate>
      <Question number={number} optional={false} title="Dans quelle langue sera-t-il écrit ?" hint="La langue de votre ebook et de vos textes de vente.">
        <div role="radiogroup" aria-label="Langue" className="flex flex-col gap-3 sm:max-w-[420px]">
          {LANGUAGE_KEYS.map(({ key, language }) => {
            const selected = answers.language === language;
            return (
              <button
                key={language}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => choose(language)}
                className={cn(
                  "flex h-14 items-center gap-3 rounded-2xl px-3 text-left text-[18px] transition-[background-color,box-shadow] outline-none focus-visible:ring-2 focus-visible:ring-[#8E88F0]",
                  selected
                    ? "bg-[#F0EFFF] shadow-[0_0_0_2px_#8E88F0]"
                    : "bg-white shadow-[0_0_0_1px_rgba(37,23,42,0.1),0_6px_22px_rgba(37,23,42,0.05)] hover:bg-[#FBFAFF]",
                )}
              >
                <kbd
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-lg font-sans text-[14px] font-semibold",
                    selected ? "bg-[#8E88F0] text-white" : "bg-[#F7F1F0] text-[#6E6573]",
                  )}
                >
                  {key}
                </kbd>
                {LANGUAGE_LABELS[language]}
              </button>
            );
          })}
        </div>
        <Actions answered optional={false} />
      </Question>
    </form>
  );
}

function CoverQuestion({ next, optional, number, cover, setCover }: QuestionProps & {
  cover: File | null;
  setCover(file: File | null): void;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>();

  useEffect(() => {
    if (!cover) return setPreviewUrl(undefined);
    const url = URL.createObjectURL(cover);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [cover]);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!ACCEPTED_COVER_TYPES.split(",").includes(file.type)) return setProblem("Choisissez une image JPEG, PNG ou WebP.");
    if (file.size > MAX_COVER_INPUT_BYTES) return setProblem("Cette image dépasse 15 Mo.");
    setProblem(null);
    setCover(file);
  }

  return (
    <form onSubmit={submitWith(() => next())} noValidate>
      <Question
        number={number}
        optional={optional}
        title="Avez-vous déjà une couverture ?"
        hint="L'image de votre produit. Vous pourrez l'ajouter plus tard."
      >
        <input id="question-cover" type="file" accept={ACCEPTED_COVER_TYPES} className="sr-only" onChange={pick} />
        {cover ? (
          <div className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-[0_0_0_1px_rgba(37,23,42,0.08),0_6px_22px_rgba(37,23,42,0.06)]">
            <ProjectCover path={null} previewUrl={previewUrl} className="w-16 shrink-0 shadow-raised" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="truncate text-[16px] font-medium">{cover.name}</p>
              <div className="flex flex-wrap gap-2">
                <label htmlFor="question-cover" className={cn(PRIMARY, PLAIN, "h-9 cursor-pointer rounded-lg px-3 text-[14px]")}>
                  Changer
                </label>
                <button type="button" onClick={() => setCover(null)} className={cn(PRIMARY, "h-9 rounded-lg px-3 text-[14px] text-[#6E6573] hover:bg-[#F7F1F0]")}>
                  Retirer
                </button>
              </div>
            </div>
          </div>
        ) : (
          <label
            htmlFor="question-cover"
            className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[rgba(37,23,42,0.14)] bg-white/70 px-6 py-10 text-center transition-colors hover:border-[#8E88F0] hover:bg-white"
          >
            <span className="grid size-12 place-items-center rounded-full bg-[#F0EFFF] text-[#5B54D6]">
              <ImageIcon className="size-5" aria-hidden />
            </span>
            <span className="text-[17px] font-medium">Choisir une image</span>
            <span className="text-[14px] text-[#6E6573]">JPEG, PNG ou WebP, 15 Mo au maximum. Elle est compressée avant l'envoi.</span>
          </label>
        )}
        <ErrorLine error={problem} />
        <Actions answered={cover !== null} optional={optional} />
      </Question>
    </form>
  );
}

function RecapValue({ step, answers, cover }: { step: Exclude<StepId, "recap">; answers: Answers; cover: File | null }) {
  const empty = <span className="text-[#A59DA8]">Non renseigné</span>;
  switch (step) {
    case "benefits":
      return answers.benefits.length === 0 ? empty : (
        <ul className="flex flex-col gap-0.5">{answers.benefits.map((b, i) => <li key={`${i}-${b}`}>· {b}</li>)}</ul>
      );
    case "price": {
      const price = parsePrice(answers.price);
      return price === null ? empty : <>{formatFcfa(price)}</>;
    }
    case "language":
      return <>{LANGUAGE_LABELS[answers.language]}</>;
    case "cover":
      return cover ? <>{cover.name}</> : empty;
    default:
      return isAnswered(step, answers) ? <>{answers[step].trim()}</> : empty;
  }
}

function Recap({ answers, cover, edit, create, pending, failed, coverFailedFor, openProject }: {
  answers: Answers;
  cover: File | null;
  edit(step: StepId): void;
  create(): void;
  pending: boolean;
  failed: boolean;
  coverFailedFor: string | null;
  openProject(id: string): void;
}) {
  if (coverFailedFor) {
    return (
      <div className="flex flex-col gap-6">
        <h1 data-autofocus="" tabIndex={-1} className="text-[28px] leading-[1.12] font-semibold tracking-[-0.05em] outline-none sm:text-[44px]">
          Votre projet est créé.
        </h1>
        <p role="alert" className="rounded-2xl bg-[#FEF3C7] px-4 py-3 text-[16px] leading-[1.45] text-[#7A4B00]">
          La couverture n'a pas pu être envoyée. Vous pourrez l'ajouter depuis « Modifier le projet ».
        </p>
        <button type="button" onClick={() => openProject(coverFailedFor)} className={cn(PRIMARY, INK, "w-full sm:w-auto sm:self-start")}>
          Ouvrir mon projet <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
    );
  }

  const steps = STEP_IDS.filter((step): step is Exclude<StepId, "recap"> => step !== "recap");
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <h1 data-autofocus="" tabIndex={-1} className="text-[28px] leading-[1.12] font-semibold tracking-[-0.05em] text-balance outline-none sm:text-[44px] sm:leading-[1.08]">
          Tout est prêt ?
        </h1>
        <p className="text-[16px] leading-[1.5] text-[#6E6573] sm:text-[18px]">
          Vérifiez vos réponses. Tout reste modifiable après la création.
        </p>
      </div>
      <dl className="divide-y divide-[rgba(37,23,42,0.07)] rounded-2xl bg-white px-4 shadow-[0_0_0_1px_rgba(37,23,42,0.08),0_6px_22px_rgba(37,23,42,0.06)] sm:px-5">
        {steps.map((step) => (
          <div key={step} className="flex items-start gap-3 py-3">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:gap-4">
              <dt className="shrink-0 text-[14px] text-[#6E6573] sm:w-36 sm:pt-px">{STEP_LABELS[step]}</dt>
              <dd className="min-w-0 text-[16px] leading-[1.45] break-words">
                <RecapValue step={step} answers={answers} cover={cover} />
              </dd>
            </div>
            <button
              type="button"
              onClick={() => edit(step)}
              aria-label={`Modifier : ${STEP_LABELS[step]}`}
              className="grid size-9 shrink-0 place-items-center rounded-xl text-[#6E6573] transition-colors hover:bg-[#F7F1F0] hover:text-[#181229]"
            >
              <Pencil className="size-4" aria-hidden />
            </button>
          </div>
        ))}
      </dl>
      {failed && (
        <p role="alert" className="text-[15px] text-[#D93036]">
          Le projet n'a pas pu être créé. Vérifiez votre connexion et réessayez.
        </p>
      )}
      <button type="button" onClick={create} disabled={pending} className={cn(PRIMARY, INK, "h-14 w-full px-8 text-[17px] sm:w-auto sm:self-start")}>
        {pending ? "Création…" : "Créer le projet"} {!pending && <ArrowRight className="size-4" aria-hidden />}
      </button>
    </div>
  );
}
