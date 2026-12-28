import type { AdsService } from "../services/ads/index.ts";
import type { TextService } from "../services/text/index.ts";
import { ServiceError } from "../services/types.ts";
import { copyCreatives, type CreativeFetcher, mergeAd } from "./ads.ts";
import { ACTIVE_WINDOW_DAYS, scoreNiche, trendsSignal } from "./scoring.ts";
import { SORT_BATCH, sortBatch } from "./sorting.ts";
import type { MarketStore, NicheRow, RunStats, TrendsSignal, WatchConfig, WatchKeyword } from "./types.ts";

/** A run stops starting new work after this, and asks for another worker for what is left. */
export const WATCH_BUDGET_MS = 90_000;
const KEYWORDS_PER_RUN = 50;
const SORT_BATCHES_PER_RUN = 6;
const NICHES_PER_RUN = 40;
/** Each trend is one request to the ads source: few per run. */
const TRENDS_PER_RUN = 10;
/** Below this, a niche is too thin to spend a trends request on. */
export const MIN_ADS_FOR_TRENDS = 3;
/** The counts of a niche move with time (ads get older, new ones appear): measured again daily. */
export const SIGNAL_EVERY_HOURS = 24;
/** How long the collection waits when the source refuses more requests (quota spent, too many calls). */
export const SOURCE_PAUSE_HOURS = 3;
/** How long the sorting waits when the text service cannot answer (no key, quota spent). */
export const SORT_PAUSE_HOURS = 1;

const HOUR = 3_600_000;

export interface WatchDeps {
  store: MarketStore;
  ads: AdsService;
  text: TextService;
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
  ads_sorted: 0,
  niches_proposed: 0,
  niches_refreshed: 0,
});

/** Without a usable source, every request would fail the same way: the source is left alone. */
function isSourceDown(error: unknown): boolean {
  return error instanceof ServiceError &&
    ((error.code === "service_unavailable" && !error.retryable) || error.code === "rate_limited");
}

function isRateLimited(error: unknown): boolean {
  return error instanceof ServiceError && error.code === "rate_limited";
}

/** The text service cannot answer at all for now: the sorting waits instead of burning attempts. */
function isTextDown(error: unknown): boolean {
  return error instanceof ServiceError && (error.code === "service_unavailable" || error.code === "rate_limited");
}

const pausedAt = (until: string | null | undefined, now: number) => !!until && Date.parse(until) > now;

/**
 * One market-watch run, bounded by the admin settings and a time budget:
 * 1. collects the due keywords of each market (deduplicated by the source's reference, creatives copied
 *    right away);
 * 2. looks again at ads not seen for a while, when the admin allows requests for it;
 * 3. sorts the new ads with the text service (digital product or SaaS or neither, niche, kind of product,
 *    price stated in FCFA), proposing the niches it finds;
 * 4. measures the niches again on their ads and their searches, and scores them.
 * When the ads source refuses more requests, steps 1, 2 and the trends wait; the rest goes on.
 */
export async function runMarketWatch(deps: WatchDeps): Promise<WatchOutcome> {
  const { store, ads } = deps;
  const started = deps.now();
  const outOfTime = () => deps.now() - started > WATCH_BUDGET_MS;
  const stats = emptyStats();
  const config = await store.getConfig();
  if (!config.enabled) return { runId: null, allDone: true, stats };

  const source = ads.sourceKey;
  // The source said « no more for now »: asking again every quarter of an hour changes nothing.
  // An admin's « run now » still goes through.
  let sourceUsable = !(pausedAt(config.source_paused_until, started) && !config.run_requested_at);
  let sortingUsable = !pausedAt(config.sort_paused_until, started);
  if (!sourceUsable) {
    // Only what needs no request to the source is left: nothing to do, no run.
    const sorting = sortingUsable && (await store.adsToSort(source, 1)).length > 0;
    if (!sorting && (await nichesToRefresh(deps, config, source, false)).length === 0) {
      return { runId: null, allDone: true, stats };
    }
  }

  const runId = await store.startRun(config.run_requested_at ? "admin" : "schedule", source);
  let sourceMessage: string | null = null;
  let interrupted = false;
  let nichesLeft = false;

  const stopSource = async (error: unknown) => {
    sourceUsable = false;
    deps.log("ads source stopped", { detail: String(error) });
    if (isRateLimited(error)) {
      await store.pauseSource(new Date(deps.now() + SOURCE_PAUSE_HOURS * HOUR).toISOString());
      sourceMessage =
        `La source des publicités refuse de nouvelles demandes (quota du compte atteint ou trop de demandes). Nouvel essai dans ${SOURCE_PAUSE_HOURS} h.`;
    } else {
      sourceMessage =
        "La source des publicités est indisponible (clé absente ou refusée). La collecte reprendra au prochain passage.";
    }
  };

  try {
    // 1. Due keywords
    if (sourceUsable) {
      for (const keyword of await store.dueKeywords(config, KEYWORDS_PER_RUN, source)) {
        if (outOfTime()) {
          interrupted = true;
          break;
        }
        try {
          const count = await collectKeyword(deps, config, keyword, stats);
          await store.markKeyword(keyword.id, count, null, source);
          stats.keywords_collected++;
        } catch (error) {
          if (isSourceDown(error)) {
            await stopSource(error);
            break;
          }
          deps.log("keyword collection failed", { keyword: keyword.keyword, detail: String(error) });
          await store.markKeyword(keyword.id, 0, "La collecte de ce mot-clé n'a pas abouti.", source);
        }
      }
    }

    // 2. Reconciliation of stored ads not seen for a while (one request each: off unless the admin sets a batch)
    if (sourceUsable && !interrupted && config.recheck_batch > 0) {
      try {
        await recheckAds(deps, config, stats, outOfTime);
      } catch (error) {
        if (error === OUT_OF_TIME) interrupted = true;
        else if (isSourceDown(error)) await stopSource(error);
        else throw error;
      }
    }

    // 3. Sorting of the new ads
    const touched = new Set<string>();
    if (sortingUsable && !interrupted) {
      let niches = await store.watchNiches();
      for (let batchIndex = 0; batchIndex < SORT_BATCHES_PER_RUN; batchIndex++) {
        if (outOfTime()) {
          interrupted = true;
          break;
        }
        const batch = await store.adsToSort(source, SORT_BATCH);
        if (batch.length === 0) break;
        try {
          const outcome = await sortBatch({ store, text: deps.text, log: deps.log }, batch, niches);
          stats.ads_sorted += outcome.sorted;
          stats.niches_proposed += outcome.proposed;
          for (const id of outcome.touched) touched.add(id);
          if (outcome.proposed > 0) niches = await store.watchNiches();
        } catch (error) {
          deps.log("sorting failed", { detail: String(error) });
          if (isTextDown(error)) {
            sortingUsable = false;
            await store.pauseSorting(new Date(deps.now() + SORT_PAUSE_HOURS * HOUR).toISOString());
            break;
          }
          await store.sortFailed(batch.map((ad) => ad.id));
        }
      }
    }

    // 4. Niches: their ads and searches measured again, then scored
    if (!interrupted) {
      const due = await nichesToRefresh(deps, config, source, sourceUsable, touched);
      nichesLeft = due.length > NICHES_PER_RUN;
      let trendsAsked = 0;
      for (const niche of due.slice(0, NICHES_PER_RUN)) {
        if (outOfTime()) {
          interrupted = true;
          break;
        }
        const outcome = await refreshNiche(deps, config, niche, sourceUsable && trendsAsked < TRENDS_PER_RUN);
        if (outcome.askedTrends) trendsAsked++;
        if (outcome.sourceError) await stopSource(outcome.sourceError);
        stats.niches_refreshed++;
      }
    }

    const status = sourceMessage ? "failed" : interrupted ? "partial" : "done";
    await store.finishRun(runId, stats, status, sourceMessage);
    const keywordsLeft = sourceUsable && (await store.dueKeywords(config, 1, source)).length > 0;
    const sortingLeft = sortingUsable && (await store.adsToSort(source, 1)).length > 0;
    return { runId, allDone: !interrupted && !keywordsLeft && !sortingLeft && !nichesLeft, stats };
  } catch (error) {
    deps.log("market watch failed", { detail: String(error) });
    await store.finishRun(
      runId,
      stats,
      "failed",
      sourceMessage ?? "La collecte s'est interrompue sur une erreur. Elle reprendra au prochain passage.",
    );
    return { runId, allDone: true, stats };
  }
}

const OUT_OF_TIME = Symbol("out of time");

async function collectKeyword(
  deps: WatchDeps,
  config: WatchConfig,
  keyword: WatchKeyword,
  stats: RunStats,
): Promise<number> {
  const { store, ads } = deps;
  let pageToken: string | undefined;
  let seen = 0;
  for (let page = 0; page < config.max_pages_per_keyword && seen < config.max_ads_per_keyword; page++) {
    // Ads running now: the watch shows what works today.
    const result = await ads.search({
      query: keyword.keyword,
      country: keyword.country,
      status: "active",
      pageToken,
    });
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
          country: keyword.country === "ALL" ? null : keyword.country,
          keyword: keyword.keyword,
          market: keyword.market,
          kind: keyword.kind,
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

async function recheckAds(deps: WatchDeps, config: WatchConfig, stats: RunStats, outOfTime: () => boolean) {
  const { store, ads } = deps;
  const source = ads.sourceKey;
  for (const ad of await store.adsToRecheck(config, source, config.recheck_batch)) {
    if (outOfTime()) throw OUT_OF_TIME;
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
          market: ad.market,
          kind: ad.kind,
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

function trendsDue(niche: NicheRow, config: WatchConfig, source: string, now: number): boolean {
  return !niche.trends_checked_at ||
    Date.parse(niche.trends_checked_at) < now - config.trends_every_hours * HOUR ||
    niche.trends_signal?.source !== source;
}

/**
 * The niches to measure again: those that just received ads, those measured more than a day ago, and,
 * when the source can be asked, those whose searches are due (if they have enough ads to be worth it).
 */
async function nichesToRefresh(
  deps: WatchDeps,
  config: WatchConfig,
  source: string,
  sourceUsable: boolean,
  touched: Set<string> = new Set(),
): Promise<NicheRow[]> {
  const now = deps.now();
  return (await deps.store.watchNiches()).filter((niche) =>
    !niche.dismissed && (
      touched.has(niche.id) ||
      !niche.scored_at || Date.parse(niche.scored_at) < now - SIGNAL_EVERY_HOURS * HOUR ||
      (sourceUsable && (niche.watch_signal?.ads ?? 0) >= MIN_ADS_FOR_TRENDS &&
        trendsDue(niche, config, source, now))
    )
  );
}

async function refreshNiche(
  deps: WatchDeps,
  config: WatchConfig,
  niche: NicheRow,
  mayAskTrends: boolean,
): Promise<{ askedTrends: boolean; sourceError: unknown }> {
  const { store, ads } = deps;
  const source = ads.sourceKey;
  const now = deps.now();
  const nowIso = new Date(now).toISOString();
  const activeSince = new Date(now - ACTIVE_WINDOW_DAYS * 24 * HOUR).toISOString();
  const watch = await store.nicheWatchSignal(niche.id, config.long_running_days, source, activeSince);
  // Trends measured by another source (a demonstration) never count.
  let trends: TrendsSignal | null = niche.trends_signal?.source === source ? niche.trends_signal : null;
  let askedTrends = false;
  let sourceError: unknown = null;
  if (mayAskTrends && watch.ads >= MIN_ADS_FOR_TRENDS && trendsDue(niche, config, source, now)) {
    askedTrends = true;
    try {
      // The niche's own market, never a default region.
      const result = await ads.searchTrends({ keywords: niche.keywords, geo: niche.market });
      trends = trendsSignal(result, niche.keywords, nowIso, source);
    } catch (error) {
      if (isSourceDown(error)) {
        sourceError = error;
        askedTrends = false;
      } else {
        deps.log("trends failed", { niche: niche.id, detail: String(error) });
        trends = {
          status: "error",
          source,
          geo: niche.market,
          keywords: niche.keywords,
          average: null,
          change_pct: null,
          points: 0,
          computed_at: nowIso,
        };
      }
    }
  }
  const { score, reasons, missing } = scoreNiche(niche.market, watch, trends);
  await store.saveNicheScore(niche.id, {
    watch_signal: watch,
    trends_signal: trends,
    ...(askedTrends ? { trends_checked_at: nowIso } : {}),
    score,
    score_reasons: reasons,
    missing_sources: missing,
  });
  return { askedTrends, sourceError };
}
