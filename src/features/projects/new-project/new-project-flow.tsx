import { ArrowLeft, ArrowRight, Check, Compass, CornerDownLeft, LoaderCircle, Mic, Pencil, Plus, Square, X } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { BrandLogo } from "@/components/brand-mark";
import { HOME_PALETTE } from "@/components/home-look";
import { useUserId } from "@/features/auth/auth-provider";
import { type DictationState, useDictation, useDictationAvailable } from "@/features/dictation/use-dictation";
import { usePublishedNiches } from "@/features/niches/api";
import { useModuleSwitches } from "@/features/settings/public-settings";
import { useImposeTheme } from "@/lib/forced-theme";
import { formatFcfa } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MAX_BENEFITS } from "../offer";
import { LANGUAGE_LABELS, type ProjectLanguage } from "../project";
import { useSaveProject } from "../use-projects";
import { NICHE_CHOICES, nicheChoiceOf, PRICE_CHOICES } from "./niche-choices";
import {
  addBenefits,
  type Answers,
  appendDictation,
  applyNiche,
  chooseNiche,
  containsSuggestion,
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
  splitSentences,
  STEP_IDS,
  type StepId,
  stepError,
  textLimit,
  toggleSuggestion,
  toProjectFields,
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
const CHIP =
  "inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-left text-[15px] leading-[1.3] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#8E88F0] disabled:pointer-events-none disabled:opacity-40";
const CHIP_OFF = "bg-white text-[#181229] shadow-[0_0_0_1px_rgba(37,23,42,0.1)] hover:bg-[#F7F1F0]";
const CHIP_ON = "bg-[#181229] text-white";

const STEP_LABELS: Record<Exclude<StepId, "recap">, string> = {
  niche: "Niche",
  name: "Nom",
  audience: "Public visé",
  promise: "Promesse",
  benefits: "Bénéfices",
  price: "Prix envisagé",
  language: "Langue",
};

/** A short pause so the choice is seen before moving on. */
const ADVANCE_DELAY_MS = 320;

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

/**
 * Creating a project, one question per screen in the look of the home page. Most questions are answered
 * with a tap, the others by typing or by voice. Only the name is required; the answers are kept as a
 * draft in this browser and the project is created on the server at the end.
 */
export function NewProjectFlow() {
  useImposeTheme("light");
  const navigate = useNavigate();
  const storageKey = draftKey(useUserId());
  const save = useSaveProject();

  const [initial] = useState(() => parseDraft(readDraft(storageKey)));
  const [answers, setAnswers] = useState<Answers>(initial?.answers ?? EMPTY_ANSWERS);
  const [step, setStep] = useState<StepId>(initial?.step ?? STEP_IDS[0]);
  const [resumed, setResumed] = useState(initial !== null);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [fromRecap, setFromRecap] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);

  const index = STEP_IDS.indexOf(step);

  useEffect(() => {
    writeDraft(storageKey, hasContent(answers) ? JSON.stringify({ answers, step }) : null);
  }, [answers, step, storageKey]);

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
    setFromRecap(false);
    writeDraft(storageKey, null);
    go(STEP_IDS[0], -1);
  }

  function create() {
    const invalid = firstInvalidStep(answers);
    if (invalid) {
      edit(invalid);
      return setError(stepError(invalid, answers));
    }
    save.mutate(
      { fields: toProjectFields(answers), cover: { type: "keep" } },
      {
        onSuccess: ({ projectId }) => {
          writeDraft(storageKey, null);
          navigate(`/projets/${projectId}`, { replace: true });
        },
      },
    );
  }

  const question = step === "recap" ? null : index + 1;
  const props = { answers, update, error, next, optional: !REQUIRED_STEPS.has(step), number: question ?? QUESTION_COUNT };
  const choice = nicheChoiceOf(answers.niche);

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
        <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col justify-start pt-[5vh] sm:justify-center sm:pt-0 sm:pb-[8vh]">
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
            {step === "niche" && <NicheQuestion {...props} />}
            {step === "name" && (
              <TextQuestion
                {...props}
                field="name"
                title="Comment s'appelle votre produit ?"
                hint="Un nom de travail suffit, vous pourrez le changer."
                placeholder="Ex. : Le guide des plats express"
              />
            )}
            {step === "audience" && (
              <TextQuestion
                {...props}
                field="audience"
                long
                title="À qui s'adresse-t-il ?"
                hint={choice ? "Touchez une ou plusieurs propositions, ou décrivez votre acheteur avec vos mots." : "Décrivez la personne qui va l'acheter."}
                placeholder="Ex. : des actifs pressés qui veulent bien manger"
                suggestions={choice?.audiences}
                combine
              />
            )}
            {step === "promise" && (
              <TextQuestion
                {...props}
                field="promise"
                long
                title="Quel résultat promettez-vous ?"
                hint={choice ? "Touchez une proposition puis adaptez-la, ou dites-le avec vos mots." : "Ce que l'acheteur obtiendra, concrètement."}
                placeholder="Ex. : des repas prêts en 20 minutes"
                suggestions={choice?.promises}
              />
            )}
            {step === "benefits" && <BenefitsQuestion {...props} suggestions={choice?.benefits} />}
            {step === "price" && <PriceQuestion {...props} />}
            {step === "language" && <LanguageQuestion {...props} />}
            {step === "recap" && <Recap answers={answers} edit={edit} create={create} pending={save.isPending} failed={save.isError} />}
          </div>

          {index > 0 && (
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
function Actions({ answered, optional, busy }: { answered: boolean; optional: boolean; busy?: boolean }) {
  const skip = optional && !answered;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <button type="submit" disabled={busy} className={cn(PRIMARY, skip ? PLAIN : INK, "w-full sm:w-auto")}>
        {skip ? "Passer" : "Suivant"} <ArrowRight className="size-4" aria-hidden />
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

/** After a tap or a dictation, Entrée moves on instead of pressing the same button again. */
function focusSubmit(from: Element | null) {
  requestAnimationFrame(() => from?.closest("form")?.querySelector<HTMLElement>("button[type=submit]")?.focus({ preventScroll: true }));
}

function Suggestions({ items, selected, onPick, disabled }: {
  items: string[];
  selected(item: string): boolean;
  onPick(item: string, button: HTMLButtonElement): void;
  disabled?(item: string): boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[14px] font-medium text-[#6E6573]">Propositions</p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const on = selected(item);
          return (
            <button
              key={item}
              type="button"
              aria-pressed={on}
              disabled={!on && disabled?.(item)}
              onClick={(event) => onPick(item, event.currentTarget)}
              className={cn(CHIP, on ? CHIP_ON : CHIP_OFF)}
            >
              {on ? <Check className="size-4 shrink-0" aria-hidden /> : <Plus className="size-4 shrink-0 text-[#6E6573]" aria-hidden />}
              {item}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Dictation ---------------------------------------------------------------------------------------

const busyDictating = (state: DictationState) => state.status === "recording" || state.status === "sending";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

function MicButton({ state, start, stop, className }: {
  state: DictationState;
  start(): void;
  stop(): void;
  className?: string;
}) {
  const recording = state.status === "recording";
  const sending = state.status === "sending";
  return (
    <button
      type="button"
      onClick={recording ? stop : start}
      disabled={sending}
      aria-label={recording ? "Terminer la dictée" : sending ? "Transcription en cours" : "Dicter votre réponse"}
      title={recording ? "Terminer" : "Dicter"}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#8E88F0] focus-visible:ring-offset-2",
        recording
          ? "bg-[#D93036] text-white shadow-[0_0_0_6px_rgba(217,48,54,0.15)] hover:bg-[#B9262B] motion-safe:animate-pulse"
          : "bg-[#F0EFFF] text-[#5B54D6] hover:bg-[#E4E2FF]",
        className,
      )}
    >
      {recording ? (
        <Square className="size-4 fill-current" aria-hidden />
      ) : sending ? (
        <LoaderCircle className="size-5 animate-spin" aria-hidden />
      ) : (
        <Mic className="size-5" aria-hidden />
      )}
    </button>
  );
}

function DictationLine({ state, empty }: { state: DictationState; empty: boolean }) {
  if (state.status === "recording") {
    return (
      <p role="status" className="flex items-start gap-2 text-[15px] leading-[1.45]">
        <span aria-hidden className="mt-[7px] size-2.5 shrink-0 rounded-full bg-[#D93036] motion-safe:animate-pulse" />
        <span>
          <span className="whitespace-nowrap text-[#B9262B]">Je vous écoute… <span className="tabular-nums">{clock(state.seconds)}</span></span>{" "}
          <span className="text-[#6E6573]">Touchez le carré rouge quand vous avez fini.</span>
        </span>
      </p>
    );
  }
  if (state.status === "sending") {
    return <p role="status" className="text-[15px] text-[#5B54D6]">Nous écrivons ce que vous avez dit…</p>;
  }
  if (state.status === "error") return <p role="alert" className="text-[15px] text-[#D93036]">{state.message}</p>;
  if (!empty) return null;
  return (
    <p className="flex items-center gap-2 text-[14px] text-[#6E6573]">
      <Mic className="size-4 shrink-0 text-[#5B54D6]" aria-hidden /> Plus rapide : touchez le micro et parlez, nous écrivons pour vous.
    </p>
  );
}

/** A field with its microphone, when dictation is available on this device. */
function useFieldDictation(language: ProjectLanguage, onText: (text: string) => void) {
  const available = useDictationAvailable();
  const ref = useRef<HTMLDivElement>(null);
  const dictation = useDictation({
    language,
    onText: (text) => {
      onText(text);
      focusSubmit(ref.current);
    },
  });
  return { available, ref, dictation, busy: busyDictating(dictation.state) };
}

// Questions ---------------------------------------------------------------------------------------

type TextField = "name" | "audience" | "promise";

function TextQuestion({ answers, update, error, next, optional, number, field, long, title, hint, placeholder, suggestions, combine }: QuestionProps & {
  field: TextField;
  long?: boolean;
  title: string;
  hint: string;
  placeholder: string;
  /** Ready-made answers: one replaces the answer, or, with `combine`, several are joined. */
  suggestions?: string[];
  combine?: boolean;
}) {
  const id = `question-${field}`;
  const voice = useFieldDictation(answers.language, (text) => update({ [field]: appendDictation(answers[field], text) }));
  const value = answers[field];
  const limit = textLimit(field);
  const length = value.trim().length;
  const common = {
    id,
    "data-autofocus": "",
    value,
    placeholder,
    "aria-invalid": !!error,
    "aria-describedby": error ? `${id}-error` : undefined,
    autoComplete: "off",
  };

  return (
    <form onSubmit={submitWith(() => !voice.busy && next())} noValidate>
      <Question number={number} optional={optional} title={title} hint={hint} htmlFor={id}>
        <div ref={voice.ref} className="flex flex-col gap-3">
          <div className="relative">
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
                className={cn(FIELD, "field-sizing-content max-h-[40vh] min-h-[120px] resize-none py-4 leading-[1.45]", voice.available && "pb-16")}
              />
            ) : (
              <input {...common} type="text" onChange={(e) => update({ [field]: e.target.value })} className={cn(FIELD, "h-14 sm:h-16", voice.available && "pr-16")} />
            )}
            {voice.available && (
              <MicButton
                {...voice.dictation}
                className={long ? "absolute right-3 bottom-3" : "absolute top-1/2 right-2.5 -translate-y-1/2"}
              />
            )}
          </div>
          {voice.available && <DictationLine state={voice.dictation.state} empty={value.trim() === ""} />}
          {length > limit * 0.8 && (
            <p className={cn("text-[14px]", length > limit ? "text-[#D93036]" : "text-[#6E6573]")}>
              {length} / {limit} caractères
            </p>
          )}
        </div>
        {suggestions && suggestions.length > 0 && (
          <Suggestions
            items={suggestions}
            selected={(item) => (combine ? containsSuggestion(value, item) : value.trim().toLowerCase() === item.toLowerCase())}
            onPick={(item, button) => {
              if (combine) return update({ [field]: toggleSuggestion(value, item) });
              update({ [field]: value.trim().toLowerCase() === item.toLowerCase() ? "" : item });
              focusSubmit(button);
            }}
          />
        )}
        <ErrorLine error={error} id={`${id}-error`} />
        <Actions answered={value.trim() !== ""} optional={optional} busy={voice.busy} />
      </Question>
    </form>
  );
}

function NicheQuestion({ answers, update, error, next, optional, number }: QuestionProps) {
  const switches = useModuleSwitches();
  const niches = usePublishedNiches();
  const catalogue = switches.niches ? (niches.data ?? []).slice(0, 6) : [];
  const listed = nicheChoiceOf(answers.niche);
  const [other, setOther] = useState(() => answers.niche.trim() !== "" && !listed && answers.nicheId === null);
  const otherInput = useRef<HTMLInputElement>(null);
  const timer = useRef<number>(undefined);
  const voice = useFieldDictation(answers.language, (text) => update(chooseNiche(answers, appendDictation(answers.niche, text))));

  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** A niche from the list moves on by itself, as a choice does in a questionnaire. */
  function pick(chosen: Answers) {
    setOther(false);
    update(chosen);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => next(chosen), ADVANCE_DELAY_MS);
  }

  function openOther() {
    window.clearTimeout(timer.current);
    setOther(true);
    if (listed || answers.nicheId) update(chooseNiche(answers, ""));
    requestAnimationFrame(() => otherInput.current?.focus());
  }

  return (
    <form onSubmit={submitWith(() => !voice.busy && next())} noValidate>
      <Question
        number={number}
        optional={optional}
        title="Dans quelle niche se place votre produit ?"
        hint="Choisissez la plus proche. Vous ne la trouvez pas ? Touchez « Autre » et écrivez-la."
      >
        <div role="group" aria-label="Niches" className="flex flex-wrap gap-2">
          {catalogue.map((niche) => {
            const on = answers.nicheId === niche.id;
            return (
              <button
                key={niche.id}
                type="button"
                aria-pressed={on}
                onClick={() => pick(applyNiche(answers, niche))}
                className={cn(CHIP, on ? CHIP_ON : CHIP_OFF)}
              >
                <Compass className="size-4 shrink-0" aria-hidden /> {niche.name}
              </button>
            );
          })}
          {NICHE_CHOICES.map((choice) => {
            const on = !other && answers.nicheId === null && listed?.id === choice.id;
            return (
              <button
                key={choice.id}
                type="button"
                aria-pressed={on}
                onClick={() => pick(chooseNiche(answers, choice.label))}
                className={cn(CHIP, on ? CHIP_ON : CHIP_OFF)}
              >
                {on && <Check className="size-4 shrink-0" aria-hidden />}
                {choice.label}
              </button>
            );
          })}
          <button type="button" aria-pressed={other} aria-expanded={other} onClick={openOther} className={cn(CHIP, other ? CHIP_ON : CHIP_OFF)}>
            <Pencil className="size-4 shrink-0" aria-hidden /> Autre
          </button>
        </div>

        {other && (
          <div ref={voice.ref} className="flex flex-col gap-3">
            <label htmlFor="question-niche" className="text-[15px] font-medium">Quelle est votre niche ?</label>
            <div className="relative">
              <input
                ref={otherInput}
                id="question-niche"
                type="text"
                autoComplete="off"
                value={answers.niche}
                placeholder="Ex. : élevage de poulets, couture, coiffure…"
                aria-invalid={!!error}
                onChange={(e) => update(chooseNiche(answers, e.target.value))}
                className={cn(FIELD, "h-14 sm:h-16", voice.available && "pr-16")}
              />
              {voice.available && <MicButton {...voice.dictation} className="absolute top-1/2 right-2.5 -translate-y-1/2" />}
            </div>
            {voice.available && <DictationLine state={voice.dictation.state} empty={answers.niche.trim() === ""} />}
          </div>
        )}
        <ErrorLine error={error} />
        <Actions answered={answers.niche.trim() !== ""} optional={optional} busy={voice.busy} />
      </Question>
    </form>
  );
}

function BenefitsQuestion({ answers, update, error, next, optional, number, suggestions }: QuestionProps & { suggestions?: string[] }) {
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const full = answers.benefits.length >= MAX_BENEFITS;
  // Dictated benefits are listed one per sentence; what does not fit stays in the field to shorten.
  const voice = useFieldDictation(answers.language, (text) => {
    const { benefits, rest } = addBenefits(answers.benefits, splitSentences(text));
    update({ benefits });
    setDraft(appendDictation(draft, rest.join(". ")));
    setProblem(rest.length > 0 ? newBenefitError(rest[0], benefits) : null);
  });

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

  function toggle(item: string) {
    const listed = answers.benefits.find((b) => b.toLowerCase() === item.toLowerCase());
    update({ benefits: listed ? answers.benefits.filter((b) => b !== listed) : addBenefits(answers.benefits, [item]).benefits });
    setProblem(null);
  }

  return (
    <form
      onSubmit={submitWith(() => {
        if (voice.busy) return;
        const benefits = add();
        if (benefits) next({ ...answers, benefits });
      })}
      noValidate
    >
      <Question
        number={number}
        optional={optional}
        title="Quels bénéfices apporte-t-il ?"
        hint={
          suggestions
            ? `Touchez les propositions qui vous conviennent, ou ajoutez les vôtres. ${MAX_BENEFITS} au maximum.`
            : `Ajoutez-les un par un, ${MAX_BENEFITS} au maximum. Vos visuels et vos textes de vente les reprendront.`
        }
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
          <div ref={voice.ref} className="flex flex-col gap-3">
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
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
                  className={cn(FIELD, "h-14 sm:h-16", voice.available && "pr-16")}
                />
                {voice.available && <MicButton {...voice.dictation} className="absolute top-1/2 right-2.5 -translate-y-1/2" />}
              </div>
              <button type="button" onClick={add} disabled={draft.trim() === ""} className={cn(PRIMARY, PLAIN, "h-14 shrink-0 px-4 sm:h-16 sm:px-5")}>
                <Plus className="size-4" aria-hidden /> <span className="hidden sm:inline">Ajouter</span>
                <span className="sr-only sm:hidden">Ajouter</span>
              </button>
            </div>
            {voice.available && <DictationLine state={voice.dictation.state} empty={draft.trim() === "" && answers.benefits.length === 0} />}
          </div>
        )}
        {full && <p className="text-[15px] text-[#6E6573]">Vous avez ajouté {MAX_BENEFITS} bénéfices, le maximum.</p>}
        {suggestions && suggestions.length > 0 && (
          <Suggestions
            items={suggestions}
            selected={(item) => answers.benefits.some((b) => b.toLowerCase() === item.toLowerCase())}
            disabled={() => full}
            onPick={(item) => toggle(item)}
          />
        )}
        <ErrorLine error={problem ?? error} />
        <Actions answered={answers.benefits.length > 0 || draft.trim() !== ""} optional={optional} busy={voice.busy} />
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
        hint="Touchez un prix ou écrivez le vôtre, en FCFA. Une estimation suffit."
        htmlFor="question-price"
      >
        <div className="flex flex-wrap gap-2" role="group" aria-label="Prix proposés">
          {PRICE_CHOICES.map((value) => {
            const on = price === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                onClick={(event) => {
                  update({ price: value.toLocaleString("fr-FR") });
                  focusSubmit(event.currentTarget);
                }}
                className={cn(CHIP, "tabular-nums", on ? CHIP_ON : CHIP_OFF)}
              >
                {formatFcfa(value)}
              </button>
            );
          })}
        </div>
        <div className="relative">
          <input
            id="question-price"
            data-autofocus=""
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={answers.price}
            placeholder="Autre montant"
            aria-invalid={!!error}
            onChange={(e) => update({ price: e.target.value })}
            className={cn(FIELD, "h-14 pr-20 sm:h-16")}
          />
          <span className="pointer-events-none absolute top-1/2 right-5 -translate-y-1/2 text-[16px] font-medium text-[#6E6573]">FCFA</span>
        </div>
        {!error && price !== null && price > 0 && !PRICE_CHOICES.includes(price) && <p className="text-[15px] text-[#6E6573]">Soit {formatFcfa(price)}</p>}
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
    timer.current = window.setTimeout(() => next(chosen), ADVANCE_DELAY_MS);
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

function RecapValue({ step, answers }: { step: Exclude<StepId, "recap">; answers: Answers }) {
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
    default:
      return isAnswered(step, answers) ? <>{answers[step].trim()}</> : empty;
  }
}

function Recap({ answers, edit, create, pending, failed }: {
  answers: Answers;
  edit(step: StepId): void;
  create(): void;
  pending: boolean;
  failed: boolean;
}) {
  const steps = STEP_IDS.filter((step): step is Exclude<StepId, "recap"> => step !== "recap");
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <h1 data-autofocus="" tabIndex={-1} className="text-[28px] leading-[1.12] font-semibold tracking-[-0.05em] text-balance outline-none sm:text-[44px] sm:leading-[1.08]">
          Tout est prêt ?
        </h1>
        <p className="text-[16px] leading-[1.5] text-[#6E6573] sm:text-[18px]">
          Vérifiez vos réponses. Tout reste modifiable après la création, et vous pourrez compléter votre offre
          (couverture, garantie, appel à l'action) depuis la page du projet.
        </p>
      </div>
      <dl className="divide-y divide-[rgba(37,23,42,0.07)] rounded-2xl bg-white px-4 shadow-[0_0_0_1px_rgba(37,23,42,0.08),0_6px_22px_rgba(37,23,42,0.06)] sm:px-5">
        {steps.map((step) => (
          <div key={step} className="flex items-start gap-3 py-3">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:gap-4">
              <dt className="shrink-0 text-[14px] text-[#6E6573] sm:w-36 sm:pt-px">{STEP_LABELS[step]}</dt>
              <dd className="min-w-0 text-[16px] leading-[1.45] break-words">
                <RecapValue step={step} answers={answers} />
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
