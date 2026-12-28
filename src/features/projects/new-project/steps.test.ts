import { describe, expect, it } from "vitest";
import { listedNiche, NICHE_OPTIONS } from "./niche-choices";
import {
  addBenefits,
  type Answers,
  appendDictation,
  applyNiche,
  chooseNiche,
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
  splitSentences,
  STEP_IDS,
  stepError,
  toProjectFields,
} from "./steps";

const answers = (patch: Partial<Answers> = {}): Answers => ({ ...EMPTY_ANSWERS, ...patch });

const niche: NicheSeed = { id: "n1", name: "Cuisine du quotidien", language: "en" };

describe("questions", () => {
  it("asks seven questions, the niche first, before the recap", () => {
    expect(QUESTION_COUNT).toBe(7);
    expect(STEP_IDS[0]).toBe("niche");
    expect(STEP_IDS.at(-1)).toBe("recap");
  });

  it("requires the name only", () => {
    expect(stepError("name", answers())).toBe("Donnez un nom à votre produit.");
    expect(stepError("name", answers({ name: "   " }))).toBe("Donnez un nom à votre produit.");
    expect(stepError("name", answers({ name: "Le guide" }))).toBeNull();
    for (const step of STEP_IDS.filter((s) => s !== "name")) expect(stepError(step, answers())).toBeNull();
  });

  it("keeps the limits of the project form", () => {
    expect(stepError("name", answers({ name: "a".repeat(121) }))).toBe("120 caractères maximum.");
    expect(stepError("audience", answers({ audience: "a".repeat(501) }))).toBe("500 caractères maximum.");
    expect(stepError("promise", answers({ promise: "a".repeat(301) }))).toBe("300 caractères maximum.");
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

describe("niche list", () => {
  it("lists distinct niches in alphabetical order", () => {
    expect(NICHE_OPTIONS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(NICHE_OPTIONS).size).toBe(NICHE_OPTIONS.length);
    expect([...NICHE_OPTIONS].sort((x, y) => x.localeCompare(y, "fr"))).toEqual(NICHE_OPTIONS);
  });

  it("recognises a listed niche whatever its case, and nothing else", () => {
    expect(listedNiche(" cuisine ")).toBe("Cuisine");
    expect(listedNiche("Élevage d'escargots")).toBeNull();
    expect(listedNiche("")).toBeNull();
  });
});

describe("dictation", () => {
  it("adds dictated words after what is written", () => {
    expect(appendDictation("", "  Des mamans pressées. ")).toBe("Des mamans pressées.");
    expect(appendDictation("Jeunes parents,", "qui travaillent")).toBe("Jeunes parents, qui travaillent");
    expect(appendDictation("Texte", "  ")).toBe("Texte");
  });

  it("turns dictated benefits into one item per sentence", () => {
    expect(splitSentences("des recettes rapides. Des menus pas chers !\n- et une liste de courses")).toEqual([
      "Des recettes rapides",
      "Des menus pas chers",
      "Et une liste de courses",
    ]);
    const { benefits, rest } = addBenefits(["Des recettes rapides"], [
      "des recettes rapides",
      "Des menus",
      "x".repeat(161),
      "C",
      "D",
      "E",
      "F",
      "G",
    ]);
    expect(benefits).toEqual(["Des recettes rapides", "Des menus", "C", "D", "E", "F"]);
    expect(rest).toEqual(["x".repeat(161), "G"]);
  });

  it("a niche from the list or typed has no catalogue link", () => {
    const linked = applyNiche(answers(), niche);
    expect(chooseNiche(linked, "Cuisine")).toMatchObject({ niche: "Cuisine", nicheId: null });
  });
});

describe("catalogue niche", () => {
  it("links the project to the niche and fills in nothing else", () => {
    const next = applyNiche(answers({ name: "Guide", promise: "Ma promesse" }), niche);
    expect(next).toEqual(answers({ name: "Guide", niche: "Cuisine du quotidien", nicheId: "n1", promise: "Ma promesse", language: "en" }));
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
  });

  it("resumes a draft of the longer flow on the recap", () => {
    const old = JSON.stringify({ answers: { name: "Guide", guarantee: "7 jours", angle: "Local" }, step: "guarantee" });
    expect(parseDraft(old)).toEqual({ answers: answers({ name: "Guide" }), step: "recap" });
    expect(parseDraft(JSON.stringify({ answers: { guarantee: "7 jours" }, step: "cover" }))).toBeNull();
  });

  it("counts as content anything but the default language", () => {
    expect(hasContent(answers())).toBe(false);
    expect(hasContent(answers({ language: "en" }))).toBe(false);
    expect(hasContent(answers({ niche: "Cuisine" }))).toBe(true);
  });
});
