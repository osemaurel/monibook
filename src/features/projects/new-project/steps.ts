// The new-project flow, one question per screen: the questions, their rules and the draft kept in the
// browser. Kept free of React so it can be tested on its own.

import { suggestedPrice } from "@/features/niches/api";
import { BENEFIT_MAX_LENGTH, MAX_BENEFITS } from "../offer";
import type { ProjectLanguage } from "../project";
import type { ProjectFields } from "../use-projects";

export interface Answers {
  niche: string;
  /** The catalogue niche the project starts from, while its name is kept as typed. */
  nicheId: string | null;
  name: string;
  audience: string;
  promise: string;
  benefits: string[];
  /** As typed: digits, with or without spaces. */
  price: string;
  language: ProjectLanguage;
}

export const EMPTY_ANSWERS: Answers = {
  niche: "",
  nicheId: null,
  name: "",
  audience: "",
  promise: "",
  benefits: [],
  price: "",
  language: "fr",
};

// Few questions, most answered with a tap: the angle, the call to action, the guarantee and the cover
// are asked later, by the project page and by the forms that need them.
export const STEP_IDS = ["niche", "name", "audience", "promise", "benefits", "price", "language", "recap"] as const;
export type StepId = (typeof STEP_IDS)[number];

/** The questions, the recap aside: the flow counts them as « question n sur 7 ». */
export const QUESTION_COUNT = STEP_IDS.length - 1;

/** Only the name is required; every other question can be passed. */
export const REQUIRED_STEPS: ReadonlySet<StepId> = new Set(["name"]);

export const MAX_PRICE_FCFA = 100_000_000;
const TEXT_LIMITS = { niche: 200, name: 120, audience: 500, promise: 300 } as const;
export type TextStep = keyof typeof TEXT_LIMITS;

export function textLimit(step: TextStep): number {
  return TEXT_LIMITS[step];
}

export const digitsOnly = (value: string) => value.replace(/[\s\u00a0\u202f]/g, "");

/** The price in whole FCFA, or null when nothing (or nothing valid) was typed. */
export function parsePrice(value: string): number | null {
  const digits = digitsOnly(value);
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

/** Whether the question holds an answer (a passed question has none). */
export function isAnswered(step: StepId, answers: Answers): boolean {
  if (step === "benefits") return answers.benefits.length > 0;
  if (step === "language" || step === "recap") return true;
  return answers[step].trim() !== "";
}

/** French error of the question, or null when its answer can be kept. */
export function stepError(step: StepId, answers: Answers): string | null {
  if (step === "name" && answers.name.trim() === "") return "Donnez un nom à votre produit.";
  if (step === "price") {
    const digits = digitsOnly(answers.price);
    if (!/^\d*$/.test(digits)) return "Indiquez un montant entier en FCFA, sans décimale.";
    if (Number(digits || 0) > MAX_PRICE_FCFA) return "Ce montant est trop élevé.";
    return null;
  }
  if (step === "benefits") return benefitsListError(answers.benefits);
  if (step in TEXT_LIMITS) {
    const max = TEXT_LIMITS[step as TextStep];
    if (answers[step as TextStep].trim().length > max) return `${max} caractères maximum.`;
  }
  return null;
}

export function benefitsListError(benefits: string[]): string | null {
  if (benefits.length > MAX_BENEFITS) return `${MAX_BENEFITS} bénéfices au maximum.`;
  if (benefits.some((b) => b.length > BENEFIT_MAX_LENGTH)) {
    return `Chaque bénéfice fait ${BENEFIT_MAX_LENGTH} caractères au maximum.`;
  }
  return null;
}

/** French error for a benefit about to be added, or null. */
export function newBenefitError(benefit: string, benefits: string[]): string | null {
  const text = benefit.trim();
  if (text === "") return null;
  if (benefits.length >= MAX_BENEFITS) return `${MAX_BENEFITS} bénéfices au maximum.`;
  if (text.length > BENEFIT_MAX_LENGTH) return `${BENEFIT_MAX_LENGTH} caractères maximum.`;
  if (benefits.some((b) => same(b, text))) return "Ce bénéfice est déjà dans la liste.";
  return null;
}

/** The first question whose answer cannot be kept, so the recap can send the creator back to it. */
export function firstInvalidStep(answers: Answers): StepId | null {
  return STEP_IDS.find((step) => stepError(step, answers) !== null) ?? null;
}

// Ready-made answers -----------------------------------------------------------------------------

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether a suggested phrase is already part of the answer. */
export function containsSuggestion(text: string, suggestion: string): boolean {
  return text.toLowerCase().includes(suggestion.trim().toLowerCase());
}

/**
 * Adds a suggested phrase to the answer (« Jeunes parents, mamans qui travaillent »), or takes it out
 * when it is already there, so several can be combined and the answer stays editable.
 */
export function toggleSuggestion(text: string, suggestion: string): string {
  if (containsSuggestion(text, suggestion)) {
    const rest = text
      .replace(new RegExp(escape(suggestion.trim()), "i"), "")
      .replace(/\s*,\s*(,\s*)+/g, ", ")
      .replace(/^[\s,;]+|[\s,;]+$/g, "");
    return upperFirst(rest);
  }
  const current = text.trim().replace(/[.,;]+$/, "");
  return current === "" ? suggestion : `${current}, ${lowerFirst(suggestion)}`;
}

/** Dictated words join what is already written, after it. */
export function appendDictation(text: string, dictated: string): string {
  const addition = dictated.trim();
  if (addition === "") return text;
  return text.trim() === "" ? addition : `${text.trimEnd()} ${addition}`;
}

/** Splits dictated benefits, one per sentence. */
export function splitSentences(text: string): string[] {
  return text
    .split(/[.!?;\n]+/)
    .map((part) => part.trim().replace(/^[-•*,\s]+/, ""))
    .filter((part) => part !== "")
    .map(upperFirst);
}

/** Adds what can be added to the list; what cannot (too long, list full) is given back to edit. */
export function addBenefits(benefits: string[], candidates: string[]): { benefits: string[]; rest: string[] } {
  const next = [...benefits];
  const rest: string[] = [];
  for (const candidate of candidates) {
    if (next.some((b) => same(b, candidate))) continue;
    if (newBenefitError(candidate, next)) rest.push(candidate);
    else next.push(candidate.trim());
  }
  return { benefits: next, rest };
}

/** What a catalogue niche already says, given to the questions still unanswered. */
export interface NicheSeed {
  id: string;
  name: string;
  audience: string | null;
  promise: string | null;
  priceMin: number | null;
  priceMax: number | null;
  language: ProjectLanguage;
}

/** Starts from a catalogue niche: fills the questions left empty, never replaces an answer. */
export function applyNiche(answers: Answers, niche: NicheSeed): Answers {
  const next: Answers = { ...answers, niche: niche.name, nicheId: niche.id, language: niche.language };
  for (const step of ["audience", "promise"] as const) {
    const value = niche[step]?.trim();
    if (value && answers[step].trim() === "") next[step] = value;
  }
  const price = suggestedPrice(niche.priceMin, niche.priceMax);
  if (price !== null && answers.price.trim() === "") next.price = String(price);
  return next;
}

/** A niche chosen from the list or typed: the link to the catalogue holds only for that niche. */
export function chooseNiche(answers: Answers, niche: string): Answers {
  return { ...answers, niche, nicheId: null };
}

export function toProjectFields(answers: Answers): ProjectFields {
  const orNull = (value: string) => (value.trim() === "" ? null : value.trim());
  return {
    name: answers.name.trim(),
    niche: orNull(answers.niche),
    niche_id: answers.nicheId,
    angle: null,
    audience: orNull(answers.audience),
    promise: orNull(answers.promise),
    planned_price_fcfa: parsePrice(answers.price),
    benefits: answers.benefits.map((b) => b.trim()).filter((b) => b !== ""),
    call_to_action: null,
    guarantee: null,
    language: answers.language,
    // A new project always starts as a draft; its status is changed later, on the project.
    status: "draft",
  };
}

// The draft is a convenience of this browser only: the project itself is created on the server at the end.

export interface Draft {
  answers: Answers;
  step: StepId;
}

export function draftKey(userId: string): string {
  return `monibook.nouveau-projet.${userId}`;
}

const isString = (value: unknown): value is string => typeof value === "string";

/** Reads a stored draft, ignoring anything malformed or empty. */
export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { answers, step } = data as { answers?: Record<string, unknown>; step?: unknown };
  if (typeof answers !== "object" || answers === null) return null;
  const text = (key: keyof Answers) => (isString(answers[key]) ? (answers[key] as string) : "");
  const parsed: Answers = {
    niche: text("niche"),
    nicheId: isString(answers.nicheId) ? answers.nicheId : null,
    name: text("name"),
    audience: text("audience"),
    promise: text("promise"),
    benefits: Array.isArray(answers.benefits) ? answers.benefits.filter(isString).slice(0, MAX_BENEFITS) : [],
    price: text("price"),
    language: answers.language === "en" ? "en" : "fr",
  };
  if (!hasContent(parsed)) return null;
  // A draft from the longer flow stopped on a question that no longer exists: it resumes on the recap.
  const at = STEP_IDS.includes(step as StepId) ? (step as StepId) : "recap";
  return { answers: parsed, step: at };
}

/** Whether anything was answered, the default language aside. */
export function hasContent(answers: Answers): boolean {
  return STEP_IDS.some((step) => step !== "language" && step !== "recap" && isAnswered(step, answers));
}
