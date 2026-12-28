import { describe, expect, it } from "vitest";
import { NicheFormSchema, nicheDefaults, parseKeywords, toNicheFields } from "@/features/admin/niche-form";
import { adRefFromInput } from "@/features/competition/config";
import { deliveryPeriod, deliveryStatus, previewCreative } from "@/features/market/ads";
import { formatDate, formatFcfaRange } from "@/lib/format";
import { type Niche, projectFromNiche, suggestedPrice, toNiche } from "./api";

const NBSP = "\u00a0";

const niche: Niche = {
  id: "n1",
  name: "Cuisine rapide et économique",
  description: null,
  market: "CI",
  marketGroup: "fr_africa",
  watch: null,
  language: "fr",
  keywords: ["recettes rapides"],
  audience: "Mères actives",
  angle: "Gagner du temps",
  promise: "Des repas en 30 minutes",
  priceMin: 2000,
  priceMax: 5000,
  published: true,
  score: 49,
  reasons: [{ source: "ads", points: 35, text: "x" }],
  missing: [],
  scoredAt: null,
  demo: false,
};

describe("delivery, as we know it", () => {
  it("never says « active » without having seen it running", () => {
    expect(deliveryStatus({ stopped: false, lastSeenActiveAt: "2026-11-29T14:20:20Z" })).toBe("Vue active le 29/11/2026");
    expect(deliveryStatus({ stopped: true, lastSeenActiveAt: "2026-11-29T14:20:20Z" })).toBe("Diffusion arrêtée");
    expect(deliveryStatus({ stopped: null, lastSeenActiveAt: null })).toBe("Statut de diffusion inconnu");
  });

  it("counts from the first to the last day of delivery, never up to today", () => {
    expect(deliveryPeriod({ startedOn: "2026-06-22", lastShownOn: "2026-08-06", durationDays: 46 })).toBe(
      "46 jours de diffusion, du 22/06/2026 au 06/08/2026",
    );
    expect(deliveryPeriod({ startedOn: "2026-06-22", lastShownOn: null, durationDays: null })).toBe(
      "Première diffusion le 22/06/2026, date de fin inconnue",
    );
    expect(deliveryPeriod({ startedOn: null, lastShownOn: null, durationDays: null })).toBe("Dates de diffusion inconnues");
  });

  it("shows a picture of the ad, or the preview of its video", () => {
    expect(previewCreative([
      { kind: "video", path: "a/0-video.mp4", bytes: 1, mime: "video/mp4" },
      { kind: "video_preview", path: "a/0-video_preview.jpg", bytes: 1, mime: "image/jpeg" },
    ])?.path).toBe("a/0-video_preview.jpg");
    expect(previewCreative([])).toBeNull();
  });
});

describe("dates and prices", () => {
  it("never shifts a calendar day with the time zone", () => {
    expect(formatDate("2026-01-01")).toBe("01/01/2026");
  });

  it("writes a price range in FCFA without decimals", () => {
    expect(formatFcfaRange(2000, 5000)).toBe(`2${NBSP}000 à 5${NBSP}000${NBSP}FCFA`);
    expect(formatFcfaRange(null, 5000)).toBe(`5${NBSP}000${NBSP}FCFA`);
    expect(formatFcfaRange(null, null)).toBeNull();
  });
});

describe("niches", () => {
  it("never shows a score without its reasons", () => {
    const row = {
      id: "n1",
      name: "x",
      description: null,
      market: "CI",
      language: "fr",
      keywords: ["ab"],
      audience: null,
      angle: null,
      promise: null,
      price_min_fcfa: null,
      price_max_fcfa: null,
      published: true,
      score: 70,
      score_reasons: [],
      missing_sources: [],
      scored_at: null,
    };
    expect(toNiche(row).score).toBeNull();
  });

  it("labels a score measured on demonstration data", () => {
    const row = {
      id: "n1",
      name: "x",
      description: null,
      market: "CI",
      language: "fr",
      keywords: ["ab"],
      audience: null,
      angle: null,
      promise: null,
      price_min_fcfa: null,
      price_max_fcfa: null,
      published: true,
      score: 49,
      score_reasons: [{ source: "ads", points: 35, text: "x" }],
      missing_sources: [],
      scored_at: null,
    };
    expect(toNiche({ ...row, measured_source: "simulation" }).demo).toBe(true);
    expect(toNiche({ ...row, measured_source: "ad_library" }).demo).toBe(false);
  });

  it("starts a real project with everything the niche already says", () => {
    expect(projectFromNiche(niche)).toEqual({
      name: "Cuisine rapide et économique",
      niche: "Cuisine rapide et économique",
      audience: "Mères actives",
      angle: "Gagner du temps",
      promise: "Des repas en 30 minutes",
      planned_price_fcfa: 3500,
      language: "fr",
      niche_id: "n1",
    });
    expect(suggestedPrice(2000, 4000)).toBe(3000);
    expect(suggestedPrice(null, 4000)).toBe(4000);
    expect(suggestedPrice(null, null)).toBeNull();
  });
});

describe("niche form (admin)", () => {
  it("reads keywords one per line or comma separated, without duplicates", () => {
    expect(parseKeywords("Recettes rapides\ncuisine facile, recettes RAPIDES ;  repas   express ")).toEqual([
      "Recettes rapides",
      "cuisine facile",
      "repas express",
    ]);
  });

  it("refuses too many keywords and an inverted price range, in French", () => {
    const values = { ...nicheDefaults(), name: "Couture", keywords: "a1\nb2\nc3\nd4\ne5\nf6" };
    const tooMany = NicheFormSchema.safeParse(values);
    expect(tooMany.success).toBe(false);
    expect(tooMany.error?.issues[0].message).toBe("5 mots-clés au maximum.");

    const inverted = NicheFormSchema.safeParse({ ...values, keywords: "couture", price_min: "5000", price_max: "2 000" });
    expect(inverted.error?.issues[0].message).toBe("Le prix maximum doit être supérieur au prix minimum.");
  });

  it("stores integers and nulls, never empty texts", () => {
    const parsed = NicheFormSchema.parse({ ...nicheDefaults(), name: " Couture ", keywords: "couture", price_min: "2 000" });
    expect(toNicheFields(parsed)).toMatchObject({
      name: "Couture",
      description: null,
      keywords: ["couture"],
      price_min_fcfa: 2000,
      price_max_fcfa: null,
    });
    // Publishing is a decision of its own (« Publier », « Écarter »), never a side effect of editing.
    expect(toNicheFields(parsed)).not.toHaveProperty("published");
  });
});

describe("competition", () => {
  it("accepts an ad library link or a bare reference, nothing else", () => {
    expect(adRefFromInput("https://www.facebook.com/ads/library/?active_status=all&id=1037130442034659")).toBe(
      "1037130442034659",
    );
    expect(adRefFromInput(" 1037130442034659 ")).toBe("1037130442034659");
    expect(adRefFromInput("https://exemple.com/?id=1037130442034659")).toBeNull();
    expect(adRefFromInput("une publicité")).toBeNull();
  });
});
