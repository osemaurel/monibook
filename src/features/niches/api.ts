import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isDemoSource, PRODUCT_TYPES, type ProductType } from "@/features/market/ads";
import { isMarketGroup, type MarketGroup } from "@/features/market/markets";
import type { Json, Tables, TablesInsert } from "@/lib/database.types";
import { queryKeys } from "@/lib/query-client";
import { supabase } from "@/lib/supabase";

/** One reason of a score: what a source measured and the points it brings, or null when still to analyse. */
export interface ScoreReason {
  /** « ads »: score of the hand-made catalogue, before niches came from the watch. */
  source: "advertisers" | "durable" | "momentum" | "trends" | "ads";
  points: number | null;
  text: string;
}

/** What the last collection measured, as figures for the niche screen. */
export interface NicheSignals {
  /** Null until a collection covered the niche's keywords in its market. */
  ads: { totalAds: number; durableAds: number; advertisers: number; days: number } | null;
  /** Null until the search trend was asked for; « insufficient » when the market has too few searches. */
  trends:
    | { status: "ok"; average: number; changePct: number }
    | { status: "insufficient" | "error" }
    | null;
}

/** Measured on the ads of the niche in the watch. */
export interface WatchSignal {
  /** Advertisers with at least one ad still running. */
  advertisers: number;
  /** Ads of the niche still running. */
  ads: number;
  /** Of which running for `days` days or more. */
  durableAds: number;
  days: number;
  /** First shown in the last 30 days. */
  newAds: number;
  /** Share of each kind of product, most sold first. */
  productTypes: { type: ProductType; share: number }[];
  priceMin: number | null;
  priceMax: number | null;
  measuredAt: string | null;
}

export interface Niche {
  id: string;
  name: string;
  description: string | null;
  /** Country its search trends are measured in. */
  market: string;
  /** Market the niche was found in. */
  marketGroup: MarketGroup | null;
  watch: WatchSignal | null;
  language: "fr" | "en";
  keywords: string[];
  audience: string | null;
  angle: string | null;
  promise: string | null;
  priceMin: number | null;
  priceMax: number | null;
  published: boolean;
  /** Null as long as a source is missing: shown as « à analyser », never a guessed number. */
  score: number | null;
  reasons: ScoreReason[];
  missing: string[];
  scoredAt: string | null;
  /** Measured on demonstration data: the score is labelled as such, never shown as a real one. */
  demo: boolean;
  /** Only on the niche screen (NICHE_DETAIL_COLUMNS). */
  signals?: NicheSignals;
}

export const NICHE_COLUMNS =
  "id, name, description, market, market_group, watch_signal, trends_signal, language, keywords, audience, angle, promise, price_min_fcfa, price_max_fcfa, published, score, score_reasons, missing_sources, scored_at, measured_source:trends_signal->>source";

/** The niche screen also shows the measured figures behind the score. */
export const NICHE_DETAIL_COLUMNS = `${NICHE_COLUMNS}, ads_signal`;

type NicheRow = Pick<
  Tables<"niches">,
  | "id"
  | "name"
  | "description"
  | "market"
  | "language"
  | "keywords"
  | "audience"
  | "angle"
  | "promise"
  | "price_min_fcfa"
  | "price_max_fcfa"
  | "published"
  | "score"
  | "score_reasons"
  | "missing_sources"
  | "scored_at"
> & {
  measured_source?: string | null;
  ads_signal?: Json | null;
  trends_signal?: Json | null;
  market_group?: string | null;
  watch_signal?: Json | null;
};

function toWatchSignal(value: Json | null | undefined): WatchSignal | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const num = (v: Json | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const types = value.product_types && typeof value.product_types === "object" && !Array.isArray(value.product_types)
    ? Object.entries(value.product_types)
      .filter((entry): entry is [ProductType, number] => entry[0] in PRODUCT_TYPES && typeof entry[1] === "number")
    : [];
  const typed = types.reduce((sum, [, n]) => sum + n, 0);
  return {
    advertisers: num(value.advertisers) ?? 0,
    ads: num(value.ads) ?? 0,
    durableAds: num(value.long_running_ads) ?? 0,
    days: num(value.long_running_days) ?? 30,
    newAds: num(value.new_ads_30d) ?? 0,
    productTypes: types
      .map(([type, n]) => ({ type, share: typed ? Math.round((n / typed) * 100) : 0 }))
      .sort((a, b) => b.share - a.share),
    priceMin: num(value.price_min_fcfa),
    priceMax: num(value.price_max_fcfa),
    measuredAt: typeof value.measured_at === "string" ? value.measured_at : null,
  };
}

function toSignals(ads: Json | null | undefined, trends: Json | null | undefined): NicheSignals {
  const record = (value: Json | null | undefined) =>
    value && typeof value === "object" && !Array.isArray(value) ? value : null;
  const num = (value: Json | undefined) => (typeof value === "number" && Number.isFinite(value) ? value : null);
  const a = record(ads);
  const t = record(trends);
  return {
    ads: a && a.measured === true
      ? {
        totalAds: num(a.total_ads) ?? 0,
        durableAds: num(a.long_running_ads) ?? 0,
        advertisers: num(a.long_running_advertisers) ?? 0,
        days: num(a.long_running_days) ?? 0,
      }
      : null,
    trends: !t
      ? null
      : t.status === "ok" && num(t.average) !== null && num(t.change_pct) !== null
      ? { status: "ok", average: num(t.average)!, changePct: num(t.change_pct)! }
      : { status: t.status === "insufficient" ? "insufficient" : "error" },
  };
}

export function toNiche(row: NicheRow): Niche {
  const reasons = Array.isArray(row.score_reasons) ? (row.score_reasons as unknown as ScoreReason[]) : [];
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    market: row.market,
    marketGroup: isMarketGroup(row.market_group) ? row.market_group : null,
    watch: toWatchSignal(row.watch_signal),
    language: row.language === "en" ? "en" : "fr",
    keywords: row.keywords,
    audience: row.audience,
    angle: row.angle,
    promise: row.promise,
    priceMin: row.price_min_fcfa,
    priceMax: row.price_max_fcfa,
    published: row.published,
    // A score is only shown with its reasons.
    score: reasons.length > 0 ? row.score : null,
    reasons,
    missing: row.missing_sources,
    scoredAt: row.scored_at,
    demo: isDemoSource(row.measured_source),
    ...("ads_signal" in row || "trends_signal" in row ? { signals: toSignals(row.ads_signal, row.trends_signal) } : {}),
  };
}

export const nicheKeys = {
  all: ["niches"] as const,
  published: ["niches", "published"] as const,
  one: (id: string) => ["niches", "one", id] as const,
};

/** The published catalogue, best measured niches first; the ones still to analyse come last. */
export function usePublishedNiches() {
  return useQuery({
    queryKey: nicheKeys.published,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("niches")
        .select(NICHE_COLUMNS)
        .eq("published", true)
        .order("score", { ascending: false, nullsFirst: false })
        .order("name");
      if (error) throw error;
      return data.map(toNiche);
    },
  });
}

export function useNiche(nicheId: string | null | undefined) {
  return useQuery({
    queryKey: nicheKeys.one(nicheId ?? ""),
    enabled: !!nicheId,
    queryFn: async () => {
      const { data, error } = await supabase.from("niches").select(NICHE_DETAIL_COLUMNS).eq("id", nicheId!).maybeSingle();
      if (error) throw error;
      return data ? toNiche(data) : null;
    },
  });
}

/** A price inside the niche's range, rounded to 500 FCFA; the creator adjusts it in the project. */
export function suggestedPrice(min: number | null, max: number | null): number | null {
  if (min !== null && max !== null) return Math.round((min + max) / 2 / 500) * 500;
  return min ?? max;
}

/** The project a niche starts: everything the niche already says, so no form asks for it again. */
export function projectFromNiche(niche: Niche): TablesInsert<"projects"> {
  return {
    name: niche.name,
    niche: niche.name,
    audience: niche.audience,
    angle: niche.angle,
    promise: niche.promise,
    planned_price_fcfa: suggestedPrice(niche.priceMin, niche.priceMax),
    language: niche.language,
    niche_id: niche.id,
  };
}

/** Creates a real project row from the niche and returns its id. */
export function useCreateProjectFromNiche() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (niche: Niche) => {
      const { data, error } = await supabase.from("projects").insert(projectFromNiche(niche)).select("id").single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.projects }),
  });
}
