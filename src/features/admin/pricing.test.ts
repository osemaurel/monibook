import { describe, expect, it } from "vitest";
import { cheapestSource, minimumCredits, revenueOf, simulateMargins } from "./pricing";
import { parseModules, parseOffers } from "@/features/settings/public-settings";

const packs = [
  { id: "starter", label: "Découverte", credits: 50, price_fcfa: 5000 }, // 100 FCFA le crédit
  { id: "pro", label: "Pro", credits: 300, price_fcfa: 24000 }, // 80 FCFA le crédit
];

describe("margin simulator", () => {
  it("prices the credits of a generation in each pack", () => {
    expect(revenueOf(4, packs[0])).toBe(400);
    expect(revenueOf(4, packs[1])).toBe(320);
  });

  it("gives the margin and its rate for each pack", () => {
    expect(simulateMargins(4, 120, packs)).toEqual([
      { id: "starter", label: "Découverte", revenue: 400, margin: 280, rate: 70 },
      { id: "pro", label: "Pro", revenue: 320, margin: 200, rate: 63 },
    ]);
  });

  it("shows a loss as a negative margin", () => {
    const [row] = simulateMargins(1, 150, [packs[0]]);
    expect(row.margin).toBe(-50);
    expect(row.rate).toBe(-50);
  });

  it("finds the pack with the cheapest credit", () => {
    expect(cheapestSource(packs)?.id).toBe("pro");
    expect(cheapestSource([])).toBeNull();
  });

  it("finds the smallest price that keeps the target margin on the cheapest credit", () => {
    // 120 FCFA of cost, credit at 80 FCFA, 60 % of margin: 120 / (80 × 0.4) = 3.75 -> 4 credits.
    expect(minimumCredits(120, packs, 60)).toBe(4);
    const [, pro] = simulateMargins(4, 120, packs);
    expect(pro.rate).toBeGreaterThanOrEqual(60);
    expect(minimumCredits(0, packs, 60)).toBe(1);
    expect(minimumCredits(120, [], 60)).toBeNull();
    expect(minimumCredits(120, packs, 100)).toBeNull();
  });
});

describe("public settings", () => {
  it("keeps modules on unless switched off", () => {
    expect(parseModules({ videos: false })).toMatchObject({ videos: false, ebook: true, niches: true });
    expect(parseModules(null).copy).toBe(true);
  });

  it("refuses incomplete offers", () => {
    expect(parseOffers(null)).toBeNull();
    expect(parseOffers({ currency: "EUR", access: { price_fcfa: 10000, credits: 30 }, packs: [] })).toBeNull();
    expect(parseOffers({ currency: "XOF", access: { price_fcfa: 99.5, credits: 30 }, packs: [] })).toBeNull();
    expect(parseOffers({ currency: "XOF", access: { price_fcfa: 10000, credits: 30 }, packs: [packs[0], { id: "x" }] }))
      .toEqual({ currency: "XOF", access: { price_fcfa: 10000, credits: 30 }, packs: [packs[0]] });
  });
});
