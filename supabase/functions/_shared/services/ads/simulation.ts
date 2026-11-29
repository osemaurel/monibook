import type { AdsAdapter, ValidAdsSearchRequest } from "./index.ts";
import { type AdPlatform, type AdRecord, durationDays } from "./model.ts";
import { demoCreativePng, toDataUrl } from "./png.ts";

// Development adapter: fictitious but consistent ads and trends, calls nothing, costs nothing.

const PAGE_SIZE = 12;
const PAGES = 2;
const ADVERTISERS = [
  "Atelier Awa",
  "Les Recettes de Fatou",
  "Coach Kouamé",
  "Boutique Digitale Dakar",
  "Ivoire Formations",
];
const PLATFORMS: AdPlatform[][] = [["facebook", "instagram"], ["facebook"], ["instagram"], [
  "facebook",
  "messenger",
]];
const COLORS = ["#f97316", "#0ea5e9", "#10b981", "#a855f7", "#f43f5e"];

function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

function day(offset: number, from = Date.now()): string {
  return new Date(from - offset * 86_400_000).toISOString().slice(0, 10);
}

/** A PNG picture (a real raster image, as a model expects), as a data link like the source's links. */
async function creativeUrl(seed: number): Promise<string> {
  return toDataUrl(await demoCreativePng(COLORS[seed % COLORS.length], seed), "image/png");
}

/** One fictitious ad, fully determined by its reference. */
async function fakeAd(ref: string, query: string): Promise<AdRecord> {
  const seed = hash(ref);
  const advertiser = ADVERTISERS[seed % ADVERTISERS.length];
  // About a third ran for a long time, some stopped, the others are recent.
  const age = [120, 75, 48, 21, 9, 4][seed % 6];
  const stopped = seed % 4 === 0;
  const startedOn = day(age);
  const lastShownOn = stopped ? day(Math.max(1, Math.floor(age / 3))) : day(0);
  const video = seed % 5 === 0;
  return {
    ref,
    advertiser: { name: advertiser, ref: `sim-page-${seed % ADVERTISERS.length}` },
    text:
      `${query.charAt(0).toUpperCase()}${query.slice(1)} : découvrez la méthode simple de ${advertiser}. ` +
      `Résultats visibles dès la première semaine, accompagnement inclus.`,
    title: `${query} — méthode complète`,
    ctaText: ["En savoir plus", "Acheter", "Envoyer un message"][seed % 3],
    // A simulated video has no playable file: only its preview image can be copied.
    creatives: [{
      kind: video ? "video" : "image",
      url: video ? "data:video/mp4;base64," : await creativeUrl(seed),
      previewUrl: video ? await creativeUrl(seed + 1) : null,
    }],
    media: video ? "video" : "image",
    startedOn,
    lastShownOn,
    running: !stopped,
    durationDays: durationDays(startedOn, lastShownOn),
    variants: 1 + (seed % 4),
    platforms: PLATFORMS[seed % PLATFORMS.length],
    landingUrl: `https://exemple.test/${encodeURIComponent(advertiser.toLowerCase().replace(/\s+/g, "-"))}`,
    sourceUrl: null,
  };
}

export function createSimulatedAdsAdapter(): AdsAdapter {
  return {
    sourceKey: "simulation",
    async search(request: ValidAdsSearchRequest) {
      const page = request.pageToken ? Number(request.pageToken) : 0;
      const ads = (await Promise.all(
        Array.from({ length: PAGE_SIZE }, (_, i) =>
          fakeAd(
            `sim-${request.country}-${hash(request.query.toLowerCase())}-${page * PAGE_SIZE + i}`,
            request.query,
          )),
      )).filter((ad) =>
        request.status === "all" ||
        (request.status === "active" ? ad.running === true : ad.running === false)
      );
      return { ads, nextPageToken: page + 1 < PAGES ? String(page + 1) : null };
    },
    async findByRef(ref) {
      return ref.startsWith("sim-") || /^\d{6,25}$/.test(ref)
        ? await fakeAd(ref, "formation en ligne")
        : null;
    },
    refFromUrl(input) {
      const text = input.trim();
      if (/^\d{6,25}$/.test(text)) return text;
      try {
        const id = new URL(text).searchParams.get("id");
        return id && /^\d{6,25}$/.test(id) ? id : null;
      } catch {
        return null;
      }
    },
    searchTrends(request) {
      // 52 weekly points per keyword, shaped by the keyword and the market.
      const start = Date.now() - 52 * 7 * 86_400_000;
      const points = Array.from({ length: 52 }, (_, week) => {
        const values: Record<string, number> = {};
        for (const keyword of request.keywords) {
          const seed = hash(`${keyword}|${request.geo}`);
          const base = 20 + (seed % 50);
          const slope = ((seed >> 8) % 41 - 20) / 100;
          const wave = Math.sin((week + (seed % 13)) / 4) * 6;
          values[keyword] = Math.max(0, Math.min(100, Math.round(base * (1 + slope * week / 26) + wave)));
        }
        return { date: new Date(start + week * 7 * 86_400_000).toISOString().slice(0, 10), values };
      });
      return Promise.resolve({ geo: request.geo, points });
    },
  };
}
