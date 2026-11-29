import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Ad, AD_COLUMNS, isDemoSource, toAd } from "@/features/market/ads";
import type { Tables, TablesInsert } from "@/lib/database.types";
import { queryKeys } from "@/lib/query-client";
import { supabase } from "@/lib/supabase";

/** One reason of a score: what a source measured and the points it brings, or null when still to analyse. */
export interface ScoreReason {
  source: "ads" | "trends";
  points: number | null;
  text: string;
}

export interface Niche {
  id: string;
  name: string;
  description: string | null;
  market: string;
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
}

export const NICHE_COLUMNS =
  "id, name, description, market, language, keywords, audience, angle, promise, price_min_fcfa, price_max_fcfa, published, score, score_reasons, missing_sources, scored_at, measured_source:trends_signal->>source";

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
> & { measured_source?: string | null };

export function toNiche(row: NicheRow): Niche {
  const reasons = Array.isArray(row.score_reasons) ? (row.score_reasons as unknown as ScoreReason[]) : [];
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    market: row.market,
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
  };
}

export const nicheKeys = {
  all: ["niches"] as const,
  published: ["niches", "published"] as const,
  one: (id: string) => ["niches", "one", id] as const,
  ads: (id: string, source: string | null) => ["niches", "ads", id, source ?? ""] as const,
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
      const { data, error } = await supabase.from("niches").select(NICHE_COLUMNS).eq("id", nicheId!).maybeSingle();
      if (error) throw error;
      return data ? toNiche(data) : null;
    },
  });
}

/**
 * Ads of the niche's keywords in its market, longest delivery first, from the source in use only:
 * demonstration ads never mix with real ones.
 */
export function useNicheAds(niche: Niche | null | undefined, source: string | null | undefined, limit = 12) {
  return useQuery({
    queryKey: nicheKeys.ads(niche?.id ?? "", source ?? null),
    enabled: !!niche && source !== undefined,
    queryFn: async (): Promise<Ad[]> => {
      let query = supabase
        .from("ad_overview")
        .select(AD_COLUMNS)
        .eq("country", niche!.market)
        .overlaps("keywords", niche!.keywords.map((k) => k.trim().toLowerCase()))
        .order("duration_days", { ascending: false, nullsFirst: false })
        .limit(limit);
      if (source) query = query.eq("source", source);
      const { data, error } = await query;
      if (error) throw error;
      return data.map(toAd);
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
