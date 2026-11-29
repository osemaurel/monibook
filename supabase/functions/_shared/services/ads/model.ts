// Monibook's own model of an ad and of search trends. Adapters translate their source into it;
// business code never sees a source's format.

export const AD_PLATFORMS = [
  "facebook",
  "instagram",
  "messenger",
  "audience_network",
  "threads",
  "whatsapp",
] as const;
export type AdPlatform = (typeof AD_PLATFORMS)[number];

export type AdMedia = "image" | "video" | "carousel" | "text";

export interface AdCreative {
  kind: "image" | "video";
  /** Temporary link of the source (they expire: the market watch copies them right away). */
  url: string;
  /** Preview image of a video. */
  previewUrl: string | null;
}

export interface AdRecord {
  /** The source's own reference of the ad: the deduplication key. */
  ref: string;
  advertiser: { name: string; ref: string | null };
  text: string | null;
  title: string | null;
  ctaText: string | null;
  creatives: AdCreative[];
  media: AdMedia;
  /** First day of delivery (YYYY-MM-DD). */
  startedOn: string | null;
  /** Last day of delivery reported by the source (YYYY-MM-DD). */
  lastShownOn: string | null;
  /** true: running when observed; false: the source says it stopped; null: unknown. */
  running: boolean | null;
  /** Days from the first to the last day of delivery, never up to today. */
  durationDays: number | null;
  /** Number of variants of the same ad, when the source groups them. */
  variants: number | null;
  platforms: AdPlatform[];
  /** Where the ad leads. */
  landingUrl: string | null;
  /** Public page of the ad at the source. */
  sourceUrl: string | null;
}

/** Inclusive count of days between two YYYY-MM-DD dates; null when one is missing or inverted. */
export function durationDays(startedOn: string | null, lastShownOn: string | null): number | null {
  if (!startedOn || !lastShownOn) return null;
  const start = Date.parse(`${startedOn}T00:00:00Z`);
  const end = Date.parse(`${lastShownOn}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round((end - start) / 86_400_000) + 1;
}

export interface TrendPoint {
  /** Start of the period (YYYY-MM-DD). */
  date: string;
  /** Relative interest per keyword, 0-100 (100 = peak of the period for the query). */
  values: Record<string, number>;
}

export interface TrendsResult {
  /** Market the figures describe (ISO country code). */
  geo: string;
  points: TrendPoint[];
}
