import { z } from "../deps.ts";
import { renderProjectBrief } from "../projects/context.ts";
import type { ProjectContext } from "../projects/types.ts";
import type { StructuredTextRequest } from "../services/text/index.ts";
import { ServiceError } from "../services/types.ts";

const text = (min: number, max: number, description: string) =>
  z.string().trim().min(min).max(max).describe(description);
const list = (description: string) => z.array(text(5, 300, description)).min(2).max(5);

/** What an analysis report contains. Stored as is in ad_analyses.report. */
export const AdReport = z.object({
  product: text(10, 600, "Ce qui est vendu, tel que la publicité le présente"),
  audience: text(10, 600, "À qui la publicité s'adresse, d'après la créative et le texte"),
  angle: text(10, 600, "L'angle choisi pour vendre"),
  promise_structure: text(10, 800, "Comment la promesse est construite : problème, résultat, délai, preuve…"),
  trigger: text(10, 600, "Le déclencheur principal qui pousse à agir"),
  strengths: list("Une force de la publicité"),
  weaknesses: list("Une faiblesse de la publicité"),
  positioning: text(
    20,
    1200,
    "Comment l'auteur peut se positionner face à cet annonceur, pour son propre projet",
  ),
  untapped_angles: list("Un angle que cet annonceur n'exploite pas"),
  profitability_hypothesis: z
    .string()
    .trim()
    .max(600)
    .nullable()
    .describe(
      "Uniquement si la durée de diffusion est connue : ce qu'elle laisse supposer, commençant par « Hypothèse : »",
    ),
});
export type AdReport = z.infer<typeof AdReport>;

export interface AnalysedAd {
  advertiser: string | null;
  text: string | null;
  title: string | null;
  ctaText: string | null;
  platforms: string[];
  media: string | null;
  variants: number | null;
  startedOn: string | null;
  lastShownOn: string | null;
  stopped: boolean | null;
  lastSeenActiveAt: string | null;
  durationDays: number | null;
}

const RULES = [
  "Vous êtes un analyste publicitaire spécialisé dans les produits digitaux en Afrique francophone.",
  "Vous analysez la créative jointe (image, texte incrusté, mise en scène) autant que le texte : votre analyse doit s'appuyer sur ce que vous voyez.",
  "Vous n'inventez jamais de dépenses, de budget, de ROAS, de coût par résultat ni de taux de conversion : ces données ne sont pas connues et ne doivent pas apparaître.",
  "Si vous déduisez une rentabilité de la durée de diffusion, vous l'écrivez uniquement dans « profitability_hypothesis », en commençant par « Hypothèse : ». Si la durée est inconnue, ce champ vaut null.",
  "Vous vouvoyez l'auteur et écrivez en français.",
].join("\n");

const frenchDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};

/** The facts we know for sure, stated to the model so that it does not have to guess them. */
export function deliveryFacts(ad: AnalysedAd): string[] {
  const facts: string[] = [];
  if (ad.durationDays !== null && ad.startedOn && ad.lastShownOn) {
    facts.push(
      `Durée de diffusion : ${ad.durationDays} jours, du ${frenchDate(ad.startedOn)} au ${
        frenchDate(ad.lastShownOn)
      } ` +
        "(entre la date de début et la date de fin connues, pas jusqu'à aujourd'hui).",
    );
  } else if (ad.startedOn) {
    facts.push(`Date de début : ${frenchDate(ad.startedOn)}. Date de fin inconnue : durée non calculable.`);
  } else {
    facts.push("Dates de diffusion inconnues : durée non calculable.");
  }
  if (ad.stopped) facts.push("La source indique que la diffusion est arrêtée.");
  else if (ad.lastSeenActiveAt) {
    facts.push(`Vue active le ${frenchDate(ad.lastSeenActiveAt)} (statut actuel non vérifié).`);
  } else facts.push("Statut de diffusion inconnu.");
  return facts;
}

export function analysisPrompt(input: {
  project: ProjectContext;
  ad: AnalysedAd;
  note: string | undefined;
  imageCount: number;
}): StructuredTextRequest {
  const { ad } = input;
  const lines = [
    "PUBLICITÉ À ANALYSER",
    ad.advertiser && `Annonceur : ${ad.advertiser}`,
    ad.title && `Titre : ${ad.title}`,
    ad.text && `Texte : ${ad.text}`,
    ad.ctaText && `Bouton : ${ad.ctaText}`,
    ad.platforms.length > 0 && `Plateformes : ${ad.platforms.join(", ")}`,
    ad.media && `Format : ${ad.media}`,
    ad.variants && `Variantes de la même publicité : ${ad.variants}`,
    ...deliveryFacts(ad),
    input.imageCount > 0
      ? `Créative : ${input.imageCount} image(s) jointe(s) (pour une vidéo, son image d'aperçu).`
      : "Créative : non disponible, analysez à partir du texte et dites-le.",
    "",
    "PROJET DE L'AUTEUR (pour le positionnement)",
    renderProjectBrief(input.project),
    input.note ? `\nPrécision de l'auteur : ${input.note}` : "",
  ];
  return {
    instructions: RULES,
    prompt: lines.filter((line) => line !== false && line !== null && line !== undefined && line !== "").join(
      "\n",
    ),
    temperature: 0.4,
    maxOutputTokens: 3000,
  };
}

const METRIC =
  /\b(ROAS|ROI|CPA|CPC|CPM|CTR)\b|taux de (conversion|clic)|co[uû]t par (r[ée]sultat|achat|clic)|budget (publicitaire|pub|marketing|m[ée]dia)|d[ée]pens\w* (publicitaires?|en publicit[ée])|chiffre d'affaires/i;

/** Sentences that state a spend, a return or a conversion figure: nobody knows them. */
export function inventedMetrics(report: AdReport): string[] {
  const strings = Object.values(report).flatMap((value) => Array.isArray(value) ? value : [value])
    .filter((v): v is string => typeof v === "string");
  return strings.flatMap((s) => s.split(/(?<=[.!?;])\s+|\n/)).filter((sentence) =>
    METRIC.test(sentence) && /\d/.test(sentence)
  );
}

/** Refuses invented figures (the job retries), and keeps the profitability strictly a hypothesis. */
export function checkedReport(report: AdReport, durationKnown: boolean): AdReport {
  const invented = inventedMetrics(report);
  if (invented.length > 0) {
    throw new ServiceError(
      "service_failed",
      true,
      `report states unknown metrics: ${invented.join(" | ").slice(0, 300)}`,
    );
  }
  let hypothesis = durationKnown ? report.profitability_hypothesis?.trim() || null : null;
  if (hypothesis && !/^hypoth[èe]se\s*:/i.test(hypothesis)) hypothesis = `Hypothèse : ${hypothesis}`;
  return { ...report, profitability_hypothesis: hypothesis };
}
