import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { type Ad, AD_COLUMNS, type AdKind, toAd } from "@/features/market/ads";
import { isMarketGroup, type MarketGroup } from "@/features/market/markets";
import { supabase } from "@/lib/supabase";

/** How the watch lists its ads: the longest running first, or the newest. */
export const WATCH_SORTS = { durable: "Plus longue diffusion", recent: "Plus récentes" } as const;
export type WatchSort = keyof typeof WATCH_SORTS;

export const WATCH_FORMATS = { image: "Image", video: "Vidéo" } as const;
export type WatchFormat = keyof typeof WATCH_FORMATS;

export interface WatchFilters {
  market: MarketGroup | null;
  kind: AdKind | null;
  format: WatchFormat | null;
  sort: WatchSort;
  nicheId: string | null;
  advertiser: string | null;
}

export const PAGE_SIZE = 24;
/** Ads seen running in the last 30 days, as the niches count them (`ACTIVE_WINDOW_DAYS` on the server). */
export const ACTIVE_WINDOW_DAYS = 30;

/** Start of the window, rounded to the day so every page of a list uses the same bound. */
export function activeSince(now = new Date()): string {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - ACTIVE_WINDOW_DAYS);
  return day.toISOString();
}

/** The filters live in the address, so that a filtered list can be shared and comes back on « retour ». */
export function filtersFromParams(params: URLSearchParams): WatchFilters {
  const kind = params.get("type");
  const format = params.get("format");
  return {
    market: isMarketGroup(params.get("marche")) ? (params.get("marche") as MarketGroup) : null,
    kind: kind === "digital" || kind === "saas" ? kind : null,
    format: format === "image" || format === "video" ? format : null,
    sort: params.get("tri") === "recent" ? "recent" : "durable",
    nicheId: params.get("niche"),
    advertiser: params.get("annonceur"),
  };
}

export function paramsFromFilters(filters: WatchFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.market) params.set("marche", filters.market);
  if (filters.kind) params.set("type", filters.kind);
  if (filters.format) params.set("format", filters.format);
  if (filters.sort !== "durable") params.set("tri", filters.sort);
  if (filters.nicheId) params.set("niche", filters.nicheId);
  if (filters.advertiser) params.set("annonceur", filters.advertiser);
  return params;
}

export const watchKeys = {
  list: (filters: WatchFilters, source: string | null) => ["watch", "list", filters, source ?? ""] as const,
  one: (id: string) => ["watch", "one", id] as const,
};

/**
 * The ads of the watch: digital products and SaaS only (the sorting step set them as relevant), still
 * running, of the source in use only (demonstration ads never mix with real ones).
 */
export function useWatchAds(filters: WatchFilters, source: string | null | undefined) {
  return useInfiniteQuery({
    queryKey: watchKeys.list(filters, source ?? null),
    enabled: source !== undefined,
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<{ ads: Ad[]; total: number; next: number | null }> => {
      let query = supabase
        .from("ad_overview")
        .select(AD_COLUMNS, { count: "exact" })
        .eq("relevant", true)
        .eq("stopped", false)
        // Seen running within the month: an ad not seen since is no longer shown as running.
        .gte("last_seen_active_at", activeSince());
      if (source) query = query.eq("source", source);
      if (filters.market) query = query.eq("market", filters.market);
      if (filters.kind) query = query.eq("kind", filters.kind);
      if (filters.format === "video") query = query.eq("media", "video");
      if (filters.format === "image") query = query.in("media", ["image", "carousel"]);
      if (filters.nicheId) query = query.eq("niche_id", filters.nicheId);
      if (filters.advertiser) query = query.eq("advertiser_ref", filters.advertiser);
      query = filters.sort === "recent"
        ? query.order("started_on", { ascending: false, nullsFirst: false })
        : query.order("duration_days", { ascending: false, nullsFirst: false }).order("last_shown_on", { ascending: false });
      const { data, error, count } = await query.order("id").range(pageParam, pageParam + PAGE_SIZE - 1);
      if (error) throw error;
      const total = count ?? 0;
      const next = pageParam + PAGE_SIZE < total ? pageParam + PAGE_SIZE : null;
      return { ads: data.map(toAd), total, next };
    },
    getNextPageParam: (last) => last.next,
  });
}

export function useWatchAd(adId: string | undefined) {
  return useQuery({
    queryKey: watchKeys.one(adId ?? ""),
    enabled: !!adId,
    queryFn: async () => {
      const { data, error } = await supabase.from("ad_overview").select(AD_COLUMNS).eq("id", adId!).maybeSingle();
      if (error) throw error;
      return data ? toAd(data) : null;
    },
  });
}

/** Name of a niche, for the filter chip of the watch. */
export function useNicheName(nicheId: string | null) {
  return useQuery({
    queryKey: ["watch", "niche-name", nicheId ?? ""],
    enabled: !!nicheId,
    queryFn: async () => {
      const { data, error } = await supabase.from("niches").select("name").eq("id", nicheId!).maybeSingle();
      if (error) throw error;
      return data?.name ?? null;
    },
  });
}
