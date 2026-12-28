import type { TrendsResult } from "../services/ads/index.ts";
import { inMarket } from "./countries.ts";
import type { ScoreReason, TrendsSignal, WatchSignal } from "./types.ts";


const MIN_TREND_POINTS = 8;

export function trendsSignal(
  result: TrendsResult,
  keywords: string[],
  computedAt: string,
  source: string,
): TrendsSignal {
  const series = result.points.map((point) => {
    const values = keywords.map((k) => point.values[k]).filter((v): v is number => typeof v === "number");
    return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
  }).filter((v): v is number => v !== null);

  const base = { source, geo: result.geo, keywords, points: series.length, computed_at: computedAt };
  if (series.length < MIN_TREND_POINTS || series.every((v) => v === 0)) {
    return { ...base, status: "insufficient", average: null, change_pct: null };
  }
  const quarter = Math.max(1, Math.floor(series.length / 4));
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const first = mean(series.slice(0, quarter));
  const last = mean(series.slice(-quarter));
  return {
    ...base,
    status: "ok",
    average: Math.round(mean(series)),
    change_pct: Math.round(((last - first) / Math.max(first, 1)) * 100),
  };
}

/** Points out of 25 for a count: the first ones matter most. */
function countPoints(count: number, scale: [number, number, number, number, number]): number {
  if (count <= 0) return 0;
  if (count === 1) return scale[0];
  if (count <= 3) return scale[1];
  if (count <= 6) return scale[2];
  if (count <= 10) return scale[3];
  return scale[4];
}

function growthPoints(change: number): number {
  if (change >= 30) return 13;
  if (change >= 10) return 9;
  if (change > -10) return 6;
  if (change > -30) return 3;
  return 0;
}

export const REASON_POINTS = 25;
/** The signal of a niche only counts the ads seen running in this window. */
export const ACTIVE_WINDOW_DAYS = 30;

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/**
 * A niche's score: four indicators out of 25 (advertisers, durable ads, new ads, searches), always
 * with their reasons. Not measured yet (no trends asked so far, or the source failed): null, the
 * screens say « à analyser ». Too few searches in the market is a measure, not a gap: that indicator
 * is left out and the score is computed on the three others.
 */
export function scoreNiche(
  market: string,
  watch: WatchSignal,
  trends: TrendsSignal | null,
): { score: number | null; reasons: ScoreReason[]; missing: string[] } {
  const where = inMarket(market);
  const reasons: ScoreReason[] = [];

  reasons.push({
    source: "advertisers",
    points: countPoints(watch.advertisers, [6, 12, 18, 22, 25]),
    text: watch.advertisers === 0
      ? `Aucun annonceur n'a de publicité active dans cette niche ces ${ACTIVE_WINDOW_DAYS} derniers jours.`
      : `${
        plural(watch.advertisers, "annonceur a", "annonceurs différents ont")
      } une publicité active dans cette niche (${plural(watch.ads, "publicité", "publicités")} en tout).`,
  });
  reasons.push({
    source: "durable",
    points: countPoints(watch.long_running_ads, [8, 14, 19, 23, 25]),
    text: watch.long_running_ads === 0
      ? `Aucune publicité de cette niche n'a encore ${watch.long_running_days} jours de diffusion : la demande n'est pas encore prouvée.`
      : `${
        plural(watch.long_running_ads, "publicité tourne", "publicités tournent")
      } depuis ${watch.long_running_days} jours ou plus, chez ${
        plural(watch.long_running_advertisers, "annonceur", "annonceurs")
      }. Une diffusion longue laisse supposer qu'elle est rentable : c'est une hypothèse, pas une mesure.`,
  });
  reasons.push({
    source: "momentum",
    points: countPoints(watch.new_ads_30d, [6, 12, 18, 22, 25]),
    text: watch.new_ads_30d === 0
      ? "Aucune nouvelle publicité ces 30 derniers jours."
      : `${
        plural(watch.new_ads_30d, "nouvelle publicité est apparue", "nouvelles publicités sont apparues")
      } ces 30 derniers jours.`,
  });

  if (!trends || trends.status === "error") {
    reasons.push({
      source: "trends",
      points: null,
      text: `Recherches : à analyser (pas encore mesurées ${where}).`,
    });
    return { score: null, reasons, missing: ["trends"] };
  }
  if (trends.status === "insufficient") {
    reasons.push({
      source: "trends",
      points: null,
      text: `Trop peu de recherches mesurées ${where} pour ces mots-clés : ce critère ne compte pas dans le score.`,
    });
  } else {
    const change = trends.change_pct!;
    const direction = change >= 10
      ? `en hausse de ${change} %`
      : change <= -10
      ? `en baisse de ${-change} %`
      : "stable";
    reasons.push({
      source: "trends",
      points: Math.round((trends.average! / 100) * 12) + growthPoints(change),
      text:
        `Intérêt de recherche ${direction} sur 12 mois ${where}, niveau moyen ${trends.average}/100 (indice relatif : 100 = pic de la période).`,
    });
  }

  const counted = reasons.filter((r) => r.points !== null);
  const total = counted.reduce((sum, r) => sum + r.points!, 0);
  return { score: Math.round((total * 100) / (REASON_POINTS * counted.length)), reasons, missing: [] };
}
