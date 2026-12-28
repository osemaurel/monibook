import type { SupabaseClient } from "../deps.ts";
import type { AdToSort, MarketStore, NicheRow, ProductType, StoredAd, WatchConfig, WatchSignal } from "./types.ts";

const AD_COLUMNS =
  "id, source, source_ref, advertiser_name, advertiser_ref, body, title, cta_text, landing_url, source_url, platforms, media, variants, started_on, last_shown_on, last_seen_active_at, stopped, country, market, kind, keywords, creatives, creatives_status, last_checked_at";
const NICHE_COLUMNS =
  "id, name, market_group, market, language, keywords, published, watch_signal, trends_signal, trends_checked_at, scored_at, dismissed_at";
const SORT_COLUMNS = "id, advertiser_name, body, title, cta_text, landing_url, market, kind";
/** Each unsorted ad gets this many tries before it is left aside. */
const SORT_MAX_ATTEMPTS = 3;
const CREATIVES_BUCKET = "ad-creatives";

function check(error: { message: string } | null, action: string) {
  if (error) throw new Error(`${action}: ${error.message}`);
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

export function createSupabaseMarketStore(admin: SupabaseClient): MarketStore {
  return {
    async getConfig() {
      const { data, error } = await admin.from("market_watch_config").select("*").single();
      check(error, "read market watch config");
      return data as WatchConfig;
    },
    async claim(seconds) {
      const { data, error } = await admin.rpc("claim_market_watch", { p_seconds: seconds });
      check(error, "claim market watch");
      return data === true;
    },
    async release(allDone) {
      const { error } = await admin.rpc("release_market_watch", { p_all_done: allDone });
      check(error, "release market watch");
    },
    async pauseSource(until) {
      const { error } = await admin.from("market_watch_config").update({ source_paused_until: until }).eq("id", true);
      check(error, "pause market watch");
    },
    async pauseSorting(until) {
      const { error } = await admin.from("market_watch_config").update({ sort_paused_until: until }).eq("id", true);
      check(error, "pause sorting");
    },
    async kick() {
      const { error } = await admin.rpc("kick_market_watch");
      check(error, "kick market watch");
    },
    async startRun(trigger, source) {
      const { data, error } = await admin.from("ad_collection_runs").insert({ trigger, source }).select("id")
        .single();
      check(error, "start run");
      const { error: configError } = await admin
        .from("market_watch_config")
        .update({ current_source: source })
        .eq("id", true);
      check(configError, "record source");
      return data!.id as string;
    },
    async finishRun(id, stats, status, errorMessage) {
      const { error } = await admin
        .from("ad_collection_runs")
        .update({ ...stats, status, error_message: errorMessage, finished_at: new Date().toISOString() })
        .eq("id", id);
      check(error, "finish run");
    },
    async dueKeywords(config, limit, source) {
      const conditions = [
        "last_collected_at.is.null",
        `last_collected_at.lt."${hoursAgo(config.collect_every_hours)}"`,
        "last_source.is.null",
        `last_source.neq."${source}"`,
      ];
      if (config.run_requested_at) conditions.push(`last_collected_at.lt."${config.run_requested_at}"`);
      const { data, error } = await admin
        .from("ad_watch_keywords")
        .select("id, keyword, country, market, kind")
        .eq("active", true)
        .or(conditions.join(","))
        .order("last_collected_at", { ascending: true, nullsFirst: true })
        .limit(limit);
      check(error, "due keywords");
      return data ?? [];
    },
    async markKeyword(id, resultCount, errorMessage, source) {
      const { error } = await admin
        .from("ad_watch_keywords")
        .update({
          last_collected_at: new Date().toISOString(),
          last_result_count: resultCount,
          last_error: errorMessage,
          last_source: source,
        })
        .eq("id", id);
      check(error, "mark keyword");
    },
    async findAds(source, refs) {
      if (refs.length === 0) return [];
      const { data, error } = await admin.from("ads").select(AD_COLUMNS).eq("source", source).in(
        "source_ref",
        refs,
      );
      check(error, "find ads");
      return (data ?? []) as StoredAd[];
    },
    async getAd(id) {
      const { data, error } = await admin.from("ads").select(AD_COLUMNS).eq("id", id).maybeSingle();
      check(error, "read ad");
      return data as StoredAd | null;
    },
    async saveAd(row) {
      const { data, error } = await admin
        .from("ads")
        .upsert(row, { onConflict: "source,source_ref" })
        .select(AD_COLUMNS)
        .single();
      check(error, "save ad");
      return data as StoredAd;
    },
    async setCreatives(adId, creatives, status) {
      const { error } = await admin.from("ads").update({ creatives, creatives_status: status }).eq(
        "id",
        adId,
      );
      check(error, "save creatives");
    },
    async adsToRecheck(config, source, limit) {
      if (limit === 0) return [];
      const { data, error } = await admin
        .from("ads")
        .select(AD_COLUMNS)
        .eq("source", source)
        .eq("stopped", false)
        .lt("last_checked_at", hoursAgo(config.recheck_after_hours))
        .order("last_checked_at", { ascending: true })
        .limit(limit);
      check(error, "ads to recheck");
      return (data ?? []) as StoredAd[];
    },
    async markChecked(adId) {
      const { error } = await admin.from("ads").update({ last_checked_at: new Date().toISOString() }).eq(
        "id",
        adId,
      );
      check(error, "mark ad checked");
    },
    async uploadCreative(path, file) {
      const { error } = await admin.storage.from(CREATIVES_BUCKET).upload(path, file.data, {
        contentType: file.mimeType,
        upsert: true,
      });
      check(error, "upload creative");
      return file.data.byteLength;
    },
    async downloadCreative(path) {
      const { data, error } = await admin.storage.from(CREATIVES_BUCKET).download(path);
      if (error || !data) return null;
      return {
        data: new Uint8Array(await data.arrayBuffer()),
        mimeType: data.type || "application/octet-stream",
      };
    },
    async adsToSort(source, limit) {
      // Ads of the old niche keywords have no market: they are not part of the watch.
      const { data, error } = await admin
        .from("ads")
        .select(SORT_COLUMNS)
        .eq("source", source)
        .not("market", "is", null)
        .is("classified_at", null)
        .lt("sort_attempts", SORT_MAX_ATTEMPTS)
        .order("first_collected_at", { ascending: true })
        .limit(limit);
      check(error, "ads to sort");
      return (data ?? []) as AdToSort[];
    },
    async saveSorting(results) {
      const at = new Date().toISOString();
      for (const result of results) {
        const { id, ...patch } = result;
        const { error } = await admin.from("ads").update({ ...patch, classified_at: at }).eq("id", id);
        check(error, "save sorting");
      }
    },
    async sortFailed(ids) {
      if (ids.length === 0) return;
      const { error } = await admin.rpc("ads_sort_failed", { p_ids: ids });
      check(error, "sort failed");
    },
    async watchNiches() {
      // Niches come from the watch, so they stay a few hundred at most: read whole.
      const { data, error } = await admin
        .from("niches")
        .select(NICHE_COLUMNS)
        .not("market_group", "is", null)
        .limit(5000);
      check(error, "watch niches");
      return ((data ?? []) as (NicheRow & { dismissed_at: string | null })[]).map(({ dismissed_at, ...niche }) => ({
        ...niche,
        dismissed: dismissed_at !== null,
      }));
    },
    async proposeNiche(niche) {
      const { data, error } = await admin
        .from("niches")
        .insert({ ...niche, published: false, missing_sources: ["trends"] })
        .select("id")
        .single();
      check(error, "propose niche");
      return data!.id as string;
    },
    async nicheWatchSignal(nicheId, longRunningDays, source, activeSince) {
      const { data, error } = await admin
        .from("ad_overview")
        .select("advertiser_ref, advertiser_name, duration_days, started_on, product_type, price_fcfa")
        .eq("niche_id", nicheId)
        .eq("source", source)
        .eq("relevant", true)
        .eq("stopped", false)
        .gte("last_seen_active_at", activeSince)
        .limit(5000);
      check(error, "niche ads");
      const rows = (data ?? []) as {
        advertiser_ref: string | null;
        advertiser_name: string;
        duration_days: number | null;
        started_on: string | null;
        product_type: ProductType | null;
        price_fcfa: number | null;
      }[];
      return watchSignalOf(rows, longRunningDays, new Date().toISOString());
    },
    async saveNicheScore(id, patch) {
      const { error } = await admin
        .from("niches")
        .update({ ...patch, scored_at: new Date().toISOString() })
        .eq("id", id);
      check(error, "save niche score");
    },
    async saveAnalysis(row) {
      const { data, error } = await admin
        .from("ad_analyses")
        .upsert(row, { onConflict: "job_id" })
        .select("id")
        .single();
      check(error, "save analysis");
      return data!.id as string;
    },
  };
}

/** The counts of a niche on its ads (shared with the tests' memory store). */
export function watchSignalOf(
  rows: {
    advertiser_ref: string | null;
    advertiser_name: string;
    duration_days: number | null;
    started_on: string | null;
    product_type: ProductType | null;
    price_fcfa: number | null;
  }[],
  longRunningDays: number,
  measuredAt: string,
): WatchSignal {
  const advertiser = (r: (typeof rows)[number]) => r.advertiser_ref ?? r.advertiser_name;
  const long = rows.filter((r) => (r.duration_days ?? 0) >= longRunningDays);
  const recent = new Date(Date.parse(measuredAt) - 30 * 86_400_000).toISOString().slice(0, 10);
  const types: Partial<Record<ProductType, number>> = {};
  for (const r of rows) if (r.product_type) types[r.product_type] = (types[r.product_type] ?? 0) + 1;
  const prices = rows.map((r) => r.price_fcfa).filter((p): p is number => typeof p === "number" && p > 0);
  return {
    advertisers: new Set(rows.map(advertiser)).size,
    ads: rows.length,
    long_running_ads: long.length,
    long_running_advertisers: new Set(long.map(advertiser)).size,
    long_running_days: longRunningDays,
    new_ads_30d: rows.filter((r) => r.started_on !== null && r.started_on >= recent).length,
    product_types: types,
    price_min_fcfa: prices.length > 0 ? Math.min(...prices) : null,
    price_max_fcfa: prices.length > 0 ? Math.max(...prices) : null,
    measured_at: measuredAt,
  };
}
