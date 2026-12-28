import type { SupabaseClient } from "../deps.ts";
import type { MarketStore, NicheRow, StoredAd, WatchConfig } from "./types.ts";

const AD_COLUMNS =
  "id, source, source_ref, advertiser_name, advertiser_ref, body, title, cta_text, landing_url, source_url, platforms, media, variants, started_on, last_shown_on, last_seen_active_at, stopped, country, keywords, creatives, creatives_status, last_checked_at";
const NICHE_COLUMNS = "id, name, market, keywords, trends_signal, trends_checked_at";
const CREATIVES_BUCKET = "ad-creatives";

function check(error: { message: string } | null, action: string) {
  if (error) throw new Error(`${action}: ${error.message}`);
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const lower = (values: string[]) => values.map((v) => v.trim().toLowerCase());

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
        .select("id, keyword, country")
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
    async nichesDue(config, limit, source) {
      // The catalogue is curated, so it stays small: read whole, filtered here.
      const { data, error } = await admin
        .from("niches")
        .select(NICHE_COLUMNS)
        .order("trends_checked_at", { ascending: true, nullsFirst: true })
        .limit(2000);
      check(error, "niches due");
      const threshold = Date.now() - config.trends_every_hours * 3_600_000;
      return ((data ?? []) as NicheRow[])
        .filter((n) =>
          !n.trends_checked_at || Date.parse(n.trends_checked_at) < threshold ||
          n.trends_signal?.source !== source
        )
        .slice(0, limit);
    },
    async nichesWithKeywords(keywords, country) {
      const wanted = new Set(lower(keywords));
      const { data, error } = await admin.from("niches").select(NICHE_COLUMNS).eq("market", country);
      check(error, "niches of market");
      return ((data ?? []) as NicheRow[]).filter((n) => lower(n.keywords).some((k) => wanted.has(k)));
    },
    async nicheAdsSignal(niche, longRunningDays, source) {
      const keywords = lower(niche.keywords);
      const { data: watched, error: watchedError } = await admin
        .from("ad_watch_keywords")
        .select("keyword")
        .eq("country", niche.market)
        .eq("last_source", source)
        .not("last_collected_at", "is", null);
      check(watchedError, "collected keywords");
      const measured = (watched ?? []).some((w: { keyword: string }) =>
        keywords.includes(w.keyword.trim().toLowerCase())
      );

      const { data, error } = await admin
        .from("ad_overview")
        .select("advertiser_ref, advertiser_name, duration_days")
        .eq("source", source)
        .eq("country", niche.market)
        .overlaps("keywords", keywords)
        .limit(5000);
      check(error, "niche ads");
      const rows = (data ?? []) as {
        advertiser_ref: string | null;
        advertiser_name: string;
        duration_days: number | null;
      }[];
      const long = rows.filter((r) => (r.duration_days ?? 0) >= longRunningDays);
      return {
        measured,
        total_ads: rows.length,
        long_running_ads: long.length,
        long_running_advertisers: new Set(long.map((r) => r.advertiser_ref ?? r.advertiser_name)).size,
        long_running_days: longRunningDays,
        computed_at: new Date().toISOString(),
      };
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
