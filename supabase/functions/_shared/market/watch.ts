import type { AdsService } from "../services/ads/index.ts";
import { ServiceError } from "../services/types.ts";
import { copyCreatives, type CreativeFetcher, mergeAd } from "./ads.ts";
import { scoreNiche, trendsSignal } from "./scoring.ts";
import type { MarketStore, NicheRow, RunStats, TrendsSignal, WatchConfig } from "./types.ts";

/** A run stops starting new work after this, and asks for another worker for what is left. */
export const WATCH_BUDGET_MS = 90_000;
const KEYWORDS_PER_RUN = 50;
const NICHES_PER_RUN = 10;

export interface WatchDeps {
  store: MarketStore;
  ads: AdsService;
  fetchCreative: CreativeFetcher;
  now(): number;
  log(message: string, details?: Record<string, unknown>): void;
}

export interface WatchOutcome {
  runId: string | null;
  allDone: boolean;
  stats: RunStats;
}

const emptyStats = (): RunStats => ({
  keywords_collected: 0,
  ads_new: 0,
  ads_updated: 0,
  ads_rechecked: 0,
  creatives_copied: 0,
  creatives_failed: 0,
  niches_refreshed: 0,
});

/** How long the collection waits when the source refuses more requests (quota spent, too many calls). */
export const SOURCE_PAUSE_HOURS = 3;

/** Without a usable source, every keyword would fail the same way: the run stops at once. */
function isSourceDown(error: unknown): boolean {
  return error instanceof ServiceError &&
    ((error.code === "service_unavailable" && !error.retryable) || error.code === "rate_limited");
}

function isRateLimited(error: unknown): boolean {
  return error instanceof ServiceError && error.code === "rate_limited";
}

/**
 * One market-watch run: collects the due keywords (deduplicated by the source's reference, creatives
 * copied right away), looks again at ads not seen for a while, then refreshes the niches' signals and
 * scores. Everything is bounded by the admin settings and by a time budget.
 */
export async function runMarketWatch(deps: WatchDeps): Promise<WatchOutcome> {
  const { store, ads } = deps;
  const started = deps.now();
  const outOfTime = () => deps.now() - started > WATCH_BUDGET_MS;
  const stats = emptyStats();
  const config = await store.getConfig();
  if (!config.enabled) return { runId: null, allDone: true, stats };
  // The source said « no more for now »: asking again every quarter of an hour changes nothing.
  // An admin's « run now » still goes through.
  const paused = config.source_paused_until && Date.parse(config.source_paused_until) > deps.now();
  if (paused && !config.run_requested_at) return { runId: null, allDone: true, stats };

  const source = ads.sourceKey;
  const runId = await store.startRun(config.run_requested_at ? "admin" : "schedule", source);
  const touched = new Map<string, Set<string>>(); // country -> keywords collected in this run
  let interrupted = false;

  try {
    // 1. Due keywords
    for (const keyword of await store.dueKeywords(config, KEYWORDS_PER_RUN, source)) {
      if (outOfTime()) {
        interrupted = true;
        break;
      }
      try {
        const count = await collectKeyword(deps, config, keyword.keyword, keyword.country, stats);
        await store.markKeyword(keyword.id, count, null, source);
        stats.keywords_collected++;
        const set = touched.get(keyword.country) ?? new Set<string>();
        set.add(keyword.keyword.trim().toLowerCase());
        touched.set(keyword.country, set);
      } catch (error) {
        if (isSourceDown(error)) throw error;
        deps.log("keyword collection failed", { keyword: keyword.keyword, detail: String(error) });
        await store.markKeyword(keyword.id, 0, "La collecte de ce mot-clé n'a pas abouti.", source);
      }
    }

    // 2. Reconciliation of stored ads not seen for a while
    if (!interrupted) {
      for (const ad of await store.adsToRecheck(config, source, config.recheck_batch)) {
        if (outOfTime()) {
          interrupted = true;
          break;
        }
        const record = await ads.findByRef(ad.source_ref, ad.country);
        if (!record) {
          // Not returned this time: nothing is assumed, only the check is recorded.
          await store.markChecked(ad.id);
        } else {
          const saved = await store.saveAd(
            mergeAd(ad, record, {
              source,
              observedAt: new Date(deps.now()).toISOString(),
              country: ad.country,
              keyword: null,
            }),
          );
          const copy = await copyCreatives(saved, record, {
            store,
            fetchCreative: deps.fetchCreative,
            videoMaxMb: config.video_max_mb,
          });
          stats.creatives_copied += copy.copied;
          stats.creatives_failed += copy.failed;
        }
        stats.ads_rechecked++;
      }
    }

    // 3. Niches: new trends when due, new ad signal when their keywords were collected
    if (!interrupted) {
      const niches = new Map<string, { niche: NicheRow; refreshTrends: boolean }>();
      for (const niche of await store.nichesDue(config, NICHES_PER_RUN, source)) {
        niches.set(niche.id, { niche, refreshTrends: true });
      }
      for (const [country, keywords] of touched) {
        for (const niche of await store.nichesWithKeywords([...keywords], country)) {
          if (!niches.has(niche.id)) niches.set(niche.id, { niche, refreshTrends: false });
        }
      }
      for (const { niche, refreshTrends } of niches.values()) {
        if (outOfTime()) {
          interrupted = true;
          break;
        }
        await refreshNiche(deps, config, niche, refreshTrends);
        stats.niches_refreshed++;
      }
    }

    const status = interrupted ? "partial" : "done";
    await store.finishRun(runId, stats, status, null);
    return {
      runId,
      allDone: !interrupted && (await store.dueKeywords(config, 1, source)).length === 0,
      stats,
    };
  } catch (error) {
    deps.log("market watch failed", { detail: String(error) });
    if (isRateLimited(error)) {
      await store.pauseSource(new Date(deps.now() + SOURCE_PAUSE_HOURS * 3_600_000).toISOString());
    }
    const message = isRateLimited(error)
      ? `La source des publicités refuse de nouvelles demandes (quota du compte atteint ou trop de demandes). Nouvel essai dans ${SOURCE_PAUSE_HOURS} h.`
      : isSourceDown(error)
      ? "La source des publicités est indisponible (clé absente ou refusée). La collecte reprendra au prochain passage."
      : "La collecte s'est interrompue sur une erreur. Elle reprendra au prochain passage.";
    await store.finishRun(runId, stats, "failed", message);
    return { runId, allDone: true, stats };
  }
}

async function collectKeyword(
  deps: WatchDeps,
  config: WatchConfig,
  keyword: string,
  country: string,
  stats: RunStats,
): Promise<number> {
  const { store, ads } = deps;
  let pageToken: string | undefined;
  let seen = 0;
  for (let page = 0; page < config.max_pages_per_keyword && seen < config.max_ads_per_keyword; page++) {
    const result = await ads.search({ query: keyword, country, status: "all", pageToken });
    const batch = result.ads.slice(0, config.max_ads_per_keyword - seen);
    const existing = new Map(
      (await store.findAds(ads.sourceKey, batch.map((a) => a.ref))).map((a) => [a.source_ref, a]),
    );
    for (const record of batch) {
      const before = existing.get(record.ref) ?? null;
      const saved = await store.saveAd(
        mergeAd(before, record, {
          source: ads.sourceKey,
          observedAt: new Date(deps.now()).toISOString(),
          country,
          keyword,
        }),
      );
      if (before) stats.ads_updated++;
      else stats.ads_new++;
      const copy = await copyCreatives(saved, record, {
        store,
        fetchCreative: deps.fetchCreative,
        videoMaxMb: config.video_max_mb,
      });
      stats.creatives_copied += copy.copied;
      stats.creatives_failed += copy.failed;
    }
    seen += batch.length;
    if (!result.nextPageToken) break;
    pageToken = result.nextPageToken;
  }
  return seen;
}

async function refreshNiche(deps: WatchDeps, config: WatchConfig, niche: NicheRow, refreshTrends: boolean) {
  const { store, ads } = deps;
  const source = ads.sourceKey;
  const now = new Date(deps.now()).toISOString();
  const adsSignal = await store.nicheAdsSignal(niche, config.long_running_days, source);
  // Trends measured by another source (a demonstration) never count.
  let trends: TrendsSignal | null = niche.trends_signal?.source === source ? niche.trends_signal : null;
  if (refreshTrends) {
    try {
      // The niche's own market, never a default region.
      const result = await ads.searchTrends({ keywords: niche.keywords, geo: niche.market });
      trends = trendsSignal(result, niche.keywords, now, source);
    } catch (error) {
      if (isSourceDown(error)) throw error;
      deps.log("trends failed", { niche: niche.id, detail: String(error) });
      trends = {
        status: "error",
        source,
        geo: niche.market,
        keywords: niche.keywords,
        average: null,
        change_pct: null,
        points: 0,
        computed_at: now,
      };
    }
  }
  const { score, reasons, missing } = scoreNiche(niche.market, adsSignal, trends);
  await store.saveNicheScore(niche.id, {
    ads_signal: adsSignal,
    trends_signal: trends,
    ...(refreshTrends ? { trends_checked_at: now } : {}),
    score,
    score_reasons: reasons,
    missing_sources: missing,
  });
}
