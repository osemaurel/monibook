import type { TrendsResult } from "../services/ads/index.ts";
import { marketName } from "./countries.ts";
import type { AdsSignal, ScoreReason, TrendsSignal } from "./types.ts";

// A niche's score is the sum of two measured signals, each out of 50, always with its reasons.
// When a source is missing, the score stays null and the screens say « à analyser ».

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

function adsPoints(advertisers: number): number {
  if (advertisers === 0) return 0;
  if (advertisers === 1) return 15;
  if (advertisers <= 3) return 25;
  if (advertisers <= 6) return 35;
  if (advertisers <= 10) return 42;
  return 50;
}

function growthPoints(change: number): number {
  if (change >= 30) return 25;
  if (change >= 10) return 18;
  if (change > -10) return 12;
  if (change > -30) return 6;
  return 0;
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export function scoreNiche(
  market: string,
  ads: AdsSignal | null,
  trends: TrendsSignal | null,
): { score: number | null; reasons: ScoreReason[]; missing: string[] } {
  const country = marketName(market);
  const reasons: ScoreReason[] = [];
  const missing: string[] = [];

  if (!ads || !ads.measured) {
    missing.push("ads");
    reasons.push({
      source: "ads",
      points: null,
      text:
        `Publicités du marché : à analyser (aucune collecte encore faite pour ces mots-clés en ${country}).`,
    });
  } else if (ads.total_ads === 0) {
    reasons.push({
      source: "ads",
      points: 0,
      text:
        `Aucune publicité trouvée en ${country} sur ces mots-clés : marché peu exploité, ou mots-clés à revoir.`,
    });
  } else if (ads.long_running_advertisers === 0) {
    reasons.push({
      source: "ads",
      points: 0,
      text:
        `Aucune des ${ads.total_ads} publicités collectées en ${country} n'a duré ${ads.long_running_days} jours ou plus : la demande n'est pas encore prouvée.`,
    });
  } else {
    reasons.push({
      source: "ads",
      points: adsPoints(ads.long_running_advertisers),
      text: `${
        plural(ads.long_running_advertisers, "annonceur a", "annonceurs différents ont")
      } diffusé une publicité pendant au moins ${ads.long_running_days} jours en ${country} (${
        plural(ads.long_running_ads, "publicité durable", "publicités durables")
      } sur ${ads.total_ads} collectées). Une diffusion longue laisse supposer qu'elle est rentable : c'est une hypothèse, pas une mesure.`,
    });
  }

  if (!trends || trends.status === "error") {
    missing.push("trends");
    reasons.push({
      source: "trends",
      points: null,
      text: `Tendances de recherche : à analyser (pas encore mesurées en ${country}).`,
    });
  } else if (trends.status === "insufficient") {
    missing.push("trends");
    reasons.push({
      source: "trends",
      points: null,
      text:
        `Tendances de recherche : à analyser (trop peu de recherches mesurées en ${country} pour ces mots-clés).`,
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
      points: Math.round((trends.average! / 100) * 25) + growthPoints(change),
      text:
        `Intérêt de recherche ${direction} sur 12 mois en ${country}, niveau moyen ${trends.average}/100 (indice relatif : 100 = pic de la période).`,
    });
  }

  const score = missing.length === 0 ? reasons.reduce((sum, r) => sum + (r.points ?? 0), 0) : null;
  return { score, reasons, missing };
}
