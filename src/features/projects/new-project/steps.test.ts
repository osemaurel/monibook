import { describe, expect, it } from "vitest";
import {
  type Answers,
  applyNiche,
  draftKey,
  EMPTY_ANSWERS,
  firstInvalidStep,
  hasContent,
  isAnswered,
  newBenefitError,
  type NicheSeed,
  parseDraft,
  parsePrice,
  QUESTION_COUNT,
  STEP_IDS,
  stepError,
  toProjectFields,
  typeNiche,
} from "./steps";

const answers = (patch: Partial<Answers> = {}): Answers => ({ ...EMPTY_ANSWERS, ...patch });

const niche: NicheSeed = {
  id: "n1",
  name: "Cuisine du quotidien",
  audience: "Actifs pressés",
  angle: "Gain de temps",
  promise: "Des repas en 20 minutes",
  priceMin: 3000,
  priceMax: 7000,
  language: "en",
};

describe("questions", () => {
  it("counts eleven questions before the recap", () => {
    expect(QUESTION_COUNT).toBe(11);
    expect(STEP_IDS.at(-1)).toBe("recap");
  });

  it("requires the name only", () => {
    expect(stepError("name", answers())).toBe("Donnez un nom à votre projet.");
    expect(stepError("name", answers({ name: "   " }))).toBe("Donnez un nom à votre projet.");
    expect(stepError("name", answers({ name: "Le guide" }))).toBeNull();
    for (const step of STEP_IDS.filter((s) => s !== "name")) expect(stepError(step, answers())).toBeNull();
  });

  it("keeps the limits of the project form", () => {
    expect(stepError("name", answers({ name: "a".repeat(121) }))).toBe("120 caractères maximum.");
    expect(stepError("promise", answers({ promise: "a".repeat(301) }))).toBe("300 caractères maximum.");
    expect(stepError("callToAction", answers({ callToAction: "a".repeat(81) }))).toBe("80 caractères maximum.");
  });

  it("takes whole FCFA amounts, spaces allowed", () => {
    expect(parsePrice("5 000")).toBe(5000);
    expect(parsePrice("5\u202f000")).toBe(5000);
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("12,5")).toBeNull();
    expect(stepError("price", answers({ price: "12,5" }))).toBe("Indiquez un montant entier en FCFA, sans décimale.");
    expect(stepError("price", answers({ price: "100000001" }))).toBe("Ce montant est trop élevé.");
    expect(stepError("price", answers({ price: "15 000" }))).toBeNull();
  });

  it("refuses a benefit beyond six, too long or already listed", () => {
    const six = ["a", "b", "c", "d", "e", "f"];
    expect(newBenefitError("g", six)).toBe("6 bénéfices au maximum.");
    expect(newBenefitError("x".repeat(161), [])).toBe("160 caractères maximum.");
    expect(newBenefitError("Gagner du temps", ["gagner du temps"])).toBe("Ce bénéfice est déjà dans la liste.");
    expect(newBenefitError("Dépenser moins", ["Gagner du temps"])).toBeNull();
  });

  it("sends the recap back to the first answer that cannot be kept", () => {
    expect(firstInvalidStep(answers())).toBe("name");
    expect(firstInvalidStep(answers({ name: "Guide", price: "abc" }))).toBe("price");
    expect(firstInvalidStep(answers({ name: "Guide" }))).toBeNull();
  });

  it("tells a passed question from an answered one", () => {
    expect(isAnswered("audience", answers({ audience: "  " }))).toBe(false);
    expect(isAnswered("benefits", answers({ benefits: ["Un"] }))).toBe(true);
    expect(isAnswered("language", answers())).toBe(true);
  });
});

describe("catalogue niche", () => {
  it("fills the empty questions and never replaces an answer", () => {
    const { answers: next, filled } = applyNiche(answers({ name: "Guide", promise: "Ma promesse" }), niche);
    expect(next).toMatchObject({
      name: "Guide",
      niche: "Cuisine du quotidien",
      nicheId: "n1",
      audience: "Actifs pressés",
      angle: "Gain de temps",
      promise: "Ma promesse",
      price: "5000",
      language: "en",
    });
    expect(filled).toEqual(["audience", "angle", "price"]);
  });

  it("drops the link to the catalogue once the niche is renamed", () => {
    const linked = applyNiche(answers(), niche).answers;
    expect(typeNiche(linked, "Cuisine du quotidien", niche.name).nicheId).toBe("n1");
    expect(typeNiche(linked, "Cuisine africaine", niche.name).nicheId).toBeNull();
  });
});

describe("project fields", () => {
  it("creates a draft project with empty answers as null", () => {
    const fields = toProjectFields(answers({ name: "  Guide  ", price: "5 000", benefits: ["Un", " "], audience: " " }));
    expect(fields).toEqual({
      name: "Guide",
      niche: null,
      niche_id: null,
      angle: null,
      audience: null,
      promise: null,
      planned_price_fcfa: 5000,
      benefits: ["Un"],
      call_to_action: null,
      guarantee: null,
      language: "fr",
      status: "draft",
    });
  });
});

describe("draft", () => {
  it("is kept per account", () => {
    expect(draftKey("u1")).not.toBe(draftKey("u2"));
  });

  it("resumes a stored draft and ignores what is malformed or empty", () => {
    const stored = JSON.stringify({ answers: { name: "Guide", benefits: ["Un", 2], language: "xx", nicheId: 5 }, step: "price" });
    expect(parseDraft(stored)).toEqual({
      answers: answers({ name: "Guide", benefits: ["Un"] }),
      step: "price",
    });
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft("{")).toBeNull();
    expect(parseDraft(JSON.stringify({ answers: { language: "en" }, step: "niche" }))).toBeNull();
    expect(parseDraft(JSON.stringify({ answers: { name: "Guide" }, step: "ailleurs" }))?.step).toBe("name");
  });

  it("goes back to the cover question rather than the recap, the image not being stored", () => {
    expect(parseDraft(JSON.stringify({ answers: { name: "Guide" }, step: "recap" }))?.step).toBe("cover");
  });

  it("counts as content anything but the default language", () => {
    expect(hasContent(answers())).toBe(false);
    expect(hasContent(answers({ language: "en" }))).toBe(false);
    expect(hasContent(answers({ guarantee: "7 jours" }))).toBe(true);
  });
});
