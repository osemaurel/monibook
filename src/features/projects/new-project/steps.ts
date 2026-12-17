// The new-project flow, one question per screen: the questions, their rules and the draft kept in the
// browser. Kept free of React so it can be tested on its own.

import { suggestedPrice } from "@/features/niches/api";
import { BENEFIT_MAX_LENGTH, CALL_TO_ACTION_MAX_LENGTH, GUARANTEE_MAX_LENGTH, MAX_BENEFITS } from "../offer";
import type { ProjectLanguage } from "../project";
import type { ProjectFields } from "../use-projects";

export interface Answers {
  name: string;
  niche: string;
  /** The catalogue niche the project starts from, while its name is kept as typed. */
  nicheId: string | null;
  audience: string;
  promise: string;
  angle: string;
  benefits: string[];
  /** As typed: digits, with or without spaces. */
  price: string;
  language: ProjectLanguage;
  callToAction: string;
  guarantee: string;
}

export const EMPTY_ANSWERS: Answers = {
  name: "",
  niche: "",
  nicheId: null,
  audience: "",
  promise: "",
  angle: "",
  benefits: [],
  price: "",
  language: "fr",
  callToAction: "",
  guarantee: "",
};

export const STEP_IDS = [
  "name",
  "niche",
  "audience",
  "promise",
  "angle",
  "benefits",
  "price",
  "language",
  "callToAction",
  "guarantee",
  "cover",
  "recap",
] as const;
export type StepId = (typeof STEP_IDS)[number];

/** The questions, the recap aside: the flow counts them as « question n sur 11 ». */
export const QUESTION_COUNT = STEP_IDS.length - 1;

/** Only the name is required; every other question can be passed. */
export const REQUIRED_STEPS: ReadonlySet<StepId> = new Set(["name"]);

export const MAX_PRICE_FCFA = 100_000_000;
const TEXT_LIMITS = {
  name: 120,
  niche: 200,
  audience: 500,
  promise: 300,
  angle: 500,
  callToAction: CALL_TO_ACTION_MAX_LENGTH,
  guarantee: GUARANTEE_MAX_LENGTH,
} as const;
type TextStep = keyof typeof TEXT_LIMITS;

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
  if (step === "language" || step === "cover" || step === "recap") return true;
  return answers[step].trim() !== "";
}

/** French error of the question, or null when its answer can be kept. */
export function stepError(step: StepId, answers: Answers): string | null {
  if (step === "name" && answers.name.trim() === "") return "Donnez un nom à votre projet.";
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
  if (benefits.some((b) => b.toLowerCase() === text.toLowerCase())) return "Ce bénéfice est déjà dans la liste.";
  return null;
}

/** The first question whose answer cannot be kept, so the recap can send the creator back to it. */
export function firstInvalidStep(answers: Answers): StepId | null {
  return STEP_IDS.find((step) => stepError(step, answers) !== null) ?? null;
}

/** What a catalogue niche already says, given to the questions still unanswered. */
export interface NicheSeed {
  id: string;
  name: string;
  audience: string | null;
  angle: string | null;
  promise: string | null;
  priceMin: number | null;
  priceMax: number | null;
  language: ProjectLanguage;
}

/** Starts from a catalogue niche: fills the questions left empty, never replaces an answer. */
export function applyNiche(answers: Answers, niche: NicheSeed): { answers: Answers; filled: StepId[] } {
  const next: Answers = { ...answers, niche: niche.name, nicheId: niche.id, language: niche.language };
  const filled: StepId[] = [];
  for (const step of ["audience", "promise", "angle"] as const) {
    const value = niche[step]?.trim();
    if (value && answers[step].trim() === "") {
      next[step] = value;
      filled.push(step);
    }
  }
  const price = suggestedPrice(niche.priceMin, niche.priceMax);
  if (price !== null && answers.price.trim() === "") {
    next.price = String(price);
    filled.push("price");
  }
  return { answers: next, filled };
}

/** The niche typed by hand: the link to the catalogue holds only while the name is the niche's. */
export function typeNiche(answers: Answers, value: string, catalogueName: string | null): Answers {
  return { ...answers, niche: value, nicheId: catalogueName !== null && value.trim() === catalogueName ? answers.nicheId : null };
}

export function toProjectFields(answers: Answers): ProjectFields {
  const orNull = (value: string) => (value.trim() === "" ? null : value.trim());
  return {
    name: answers.name.trim(),
    niche: orNull(answers.niche),
    niche_id: answers.nicheId,
    angle: orNull(answers.angle),
    audience: orNull(answers.audience),
    promise: orNull(answers.promise),
    planned_price_fcfa: parsePrice(answers.price),
    benefits: answers.benefits.map((b) => b.trim()).filter((b) => b !== ""),
    call_to_action: orNull(answers.callToAction),
    guarantee: orNull(answers.guarantee),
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
    name: text("name"),
    niche: text("niche"),
    nicheId: isString(answers.nicheId) ? answers.nicheId : null,
    audience: text("audience"),
    promise: text("promise"),
    angle: text("angle"),
    benefits: Array.isArray(answers.benefits) ? answers.benefits.filter(isString).slice(0, MAX_BENEFITS) : [],
    price: text("price"),
    language: answers.language === "en" ? "en" : "fr",
    callToAction: text("callToAction"),
    guarantee: text("guarantee"),
  };
  if (!hasContent(parsed)) return null;
  // The cover file is never stored: a draft resumed on the cover question starts it again.
  const at = STEP_IDS.includes(step as StepId) ? (step as StepId) : "name";
  return { answers: parsed, step: at === "recap" ? "cover" : at };
}

/** Whether anything was answered, the default language aside. */
export function hasContent(answers: Answers): boolean {
  return STEP_IDS.some((step) => step !== "language" && step !== "cover" && step !== "recap" && isAnswered(step, answers));
}
