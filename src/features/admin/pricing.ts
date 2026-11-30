// Margin simulator: what a generation brings in when its credits were bought in a given pack, and the
// smallest price in credits that keeps a target margin. Integers only; FCFA results are rounded.

export interface CreditSource {
  id: string;
  label: string;
  credits: number;
  price_fcfa: number;
}

export interface MarginRow {
  id: string;
  label: string;
  /** FCFA paid by the user for the credits this generation consumes. */
  revenue: number;
  /** Revenue minus the provider cost, in FCFA (negative when losing money). */
  margin: number;
  /** Margin as a whole percentage of the revenue, null when the revenue is zero. */
  rate: number | null;
}

/** FCFA brought in by `credits` credits bought in this source, rounded to the franc. */
export function revenueOf(credits: number, source: CreditSource): number {
  return Math.round((credits * source.price_fcfa) / source.credits);
}

export function simulateMargins(credits: number, providerCost: number, sources: CreditSource[]): MarginRow[] {
  return sources
    .filter((source) => source.credits > 0)
    .map((source) => {
      const revenue = revenueOf(credits, source);
      const margin = revenue - providerCost;
      return {
        id: source.id,
        label: source.label,
        revenue,
        margin,
        rate: revenue > 0 ? Math.round((margin * 100) / revenue) : null,
      };
    });
}

/** The source where a credit is cheapest: the margin is lowest there. */
export function cheapestSource(sources: CreditSource[]): CreditSource | null {
  return sources
    .filter((source) => source.credits > 0)
    .reduce<CreditSource | null>(
      (best, source) => best === null || source.price_fcfa * best.credits < best.price_fcfa * source.credits ? source : best,
      null,
    );
}

/**
 * Smallest number of credits for which every source keeps at least `targetPercent` of margin, i.e.
 * credits × price × (100 − target) ≥ cost × packCredits × 100 for the cheapest credit.
 */
export function minimumCredits(providerCost: number, sources: CreditSource[], targetPercent: number): number | null {
  const cheapest = cheapestSource(sources);
  if (!cheapest || targetPercent < 0 || targetPercent >= 100 || providerCost < 0) return null;
  const needed = providerCost * cheapest.credits * 100;
  const perCredit = cheapest.price_fcfa * (100 - targetPercent);
  return Math.max(1, Math.ceil(needed / perCredit));
}
