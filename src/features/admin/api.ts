import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Niche, NICHE_COLUMNS, nicheKeys, toNiche } from "@/features/niches/api";
import type { Tables, TablesInsert, TablesUpdate } from "@/lib/database.types";
import { supabase } from "@/lib/supabase";

export const adminKeys = {
  isAdmin: ["admin", "is-admin"] as const,
  config: ["admin", "watch-config"] as const,
  runs: ["admin", "watch-runs"] as const,
  keywords: ["admin", "watch-keywords"] as const,
  niches: ["niches", "admin"] as const,
};

/** Admins are listed in the admins table; the database answers for the signed-in user only. */
export function useIsAdmin() {
  return useQuery({
    queryKey: adminKeys.isAdmin,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("is_admin");
      if (error) throw error;
      return data === true;
    },
  });
}

export type WatchConfig = Tables<"market_watch_config">;

/** The bounds the admin pilots, with the limits the database enforces. */
export const WATCH_BOUNDS = [
  { key: "collect_every_hours", label: "Collecter chaque mot-clé toutes les", unit: "heures", min: 1, max: 720 },
  { key: "max_ads_per_keyword", label: "Publicités au plus par mot-clé et par collecte", unit: "", min: 10, max: 500 },
  { key: "max_pages_per_keyword", label: "Pages de résultats au plus par mot-clé", unit: "", min: 1, max: 20 },
  { key: "recheck_after_hours", label: "Revérifier une publicité non revue depuis", unit: "heures", min: 6, max: 720 },
  { key: "recheck_batch", label: "Publicités revérifiées par passage", unit: "", min: 0, max: 200 },
  { key: "long_running_days", label: "Une publicité « dure » à partir de", unit: "jours", min: 7, max: 365 },
  { key: "video_max_mb", label: "Taille maximale d'une vidéo copiée (0 : aucune)", unit: "Mo", min: 0, max: 200 },
  { key: "trends_every_hours", label: "Mesurer les tendances toutes les", unit: "heures", min: 24, max: 2160 },
] as const;
export type WatchBoundKey = (typeof WATCH_BOUNDS)[number]["key"];

export function useWatchConfig() {
  return useQuery({
    queryKey: adminKeys.config,
    queryFn: async () => {
      const { data, error } = await supabase.from("market_watch_config").select("*").single();
      if (error) throw error;
      return data;
    },
    // While a requested run has not been processed, the page follows it.
    refetchInterval: (query) => (query.state.data?.run_requested_at ? 5000 : false),
  });
}

export function useUpdateWatchConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Pick<WatchConfig, WatchBoundKey | "enabled">>) => {
      const { error } = await supabase.from("market_watch_config").update(patch).eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.config }),
  });
}

/** « Lancer maintenant »: every active keyword is collected without waiting for the schedule. */
export function useRequestWatchRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("request_market_watch");
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}

export type WatchRun = Tables<"ad_collection_runs">;

/** Followed every 5 seconds while a run is going on or was just requested. */
export function useWatchRuns(follow: boolean) {
  return useQuery({
    queryKey: adminKeys.runs,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ad_collection_runs")
        .select("*")
        .order("started_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data;
    },
    refetchInterval: (query) => (follow || query.state.data?.some((run) => run.status === "running") ? 5000 : false),
  });
}

export interface WatchKeywordRow {
  id: string;
  keyword: string;
  country: string;
  /** Null for the keywords of the former hand-made niches. */
  market: string | null;
  kind: string;
  active: boolean;
  last_collected_at: string | null;
  last_result_count: number | null;
  last_error: string | null;
  last_source: string | null;
  niche: { name: string } | null;
}

export function useWatchKeywords() {
  return useQuery({
    queryKey: adminKeys.keywords,
    queryFn: async (): Promise<WatchKeywordRow[]> => {
      const { data, error } = await supabase
        .from("ad_watch_keywords")
        .select("id, keyword, country, market, kind, active, last_collected_at, last_result_count, last_error, last_source, niche:niches(name)")
        .order("market", { nullsFirst: false })
        .order("keyword");
      if (error) throw error;
      return data as unknown as WatchKeywordRow[];
    },
  });
}

function isDuplicate(error: { code?: string } | null) {
  return error?.code === "23505";
}

export function useAddWatchKeyword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (row: Pick<TablesInsert<"ad_watch_keywords">, "keyword" | "market" | "kind">) => {
      // Target keywords search the whole library; the market is given to the ads they find.
      const { error } = await supabase.from("ad_watch_keywords").insert({ ...row, country: "ALL" });
      if (isDuplicate(error)) throw new Error("Ce mot-clé est déjà suivi sur ce marché.");
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.keywords }),
  });
}

export function useSetKeywordActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string; active: boolean }) => {
      const { error } = await supabase.from("ad_watch_keywords").update({ active: args.active }).eq("id", args.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.keywords }),
  });
}

export function useDeleteWatchKeyword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("ad_watch_keywords").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.keywords }),
  });
}

/** Ads found and ads kept by the sorting, per keyword (source in use). */
export function useWatchKeywordStats() {
  return useQuery({
    queryKey: [...adminKeys.keywords, "stats"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_watch_keyword_stats");
      if (error) throw error;
      return new Map((data ?? []).map((row) => [row.keyword, { ads: row.ads, kept: row.kept }]));
    },
  });
}

export type AdminNiche = Niche & { dismissedAt: string | null };

/** Every niche, proposed and turned down ones included (the database only shows them to admins). */
export function useAdminNiches() {
  return useQuery({
    queryKey: adminKeys.niches,
    queryFn: async (): Promise<AdminNiche[]> => {
      const { data, error } = await supabase
        .from("niches")
        .select(`${NICHE_COLUMNS}, dismissed_at`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data.map((row) => ({ ...toNiche(row), dismissedAt: row.dismissed_at }));
    },
  });
}

/** Publishes a proposed niche, takes it back, turns it down or brings it back to the proposals. */
export function useSetNicheStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string; status: "published" | "proposed" | "dismissed" }) => {
      const { error } = await supabase
        .from("niches")
        .update({
          published: args.status === "published",
          dismissed_at: args.status === "dismissed" ? new Date().toISOString() : null,
        })
        .eq("id", args.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: nicheKeys.all }),
  });
}

export type NicheFields = Pick<
  TablesUpdate<"niches">,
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
>;

export function useSaveNiche() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id?: string; fields: Required<NicheFields> }) => {
      const { error } = args.id
        ? await supabase.from("niches").update(args.fields).eq("id", args.id)
        : await supabase.from("niches").insert(args.fields);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: nicheKeys.all });
      queryClient.invalidateQueries({ queryKey: adminKeys.keywords });
    },
  });
}

export function useDeleteNiche() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("niches").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: nicheKeys.all }),
  });
}
