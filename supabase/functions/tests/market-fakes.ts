import type { CreativeFetcher } from "../_shared/market/ads.ts";
import type {
  AdsSignal,
  AnalysisRow,
  MarketStore,
  NicheRow,
  RunStats,
  ScoreReason,
  StoredAd,
  TrendsSignal,
  WatchConfig,
  WatchKeyword,
} from "../_shared/market/types.ts";
import { durationDays } from "../_shared/services/ads/index.ts";
import type { BinaryFile } from "../_shared/services/types.ts";

export const CONFIG: WatchConfig = {
  enabled: true,
  collect_every_hours: 24,
  max_ads_per_keyword: 50,
  max_pages_per_keyword: 3,
  recheck_after_hours: 72,
  recheck_batch: 20,
  long_running_days: 30,
  video_max_mb: 25,
  trends_every_hours: 168,
  run_requested_at: null,
};

export interface MemoryMarket extends MarketStore {
  config: WatchConfig;
  keywords: (WatchKeyword & {
    last_collected_at: string | null;
    last_result_count: number | null;
    last_error: string | null;
    last_source?: string | null;
  })[];
  ads: StoredAd[];
  creatives: Map<string, BinaryFile>;
  niches: (NicheRow & {
    ads_signal: AdsSignal | null;
    score: number | null;
    score_reasons: ScoreReason[];
    missing_sources: string[];
  })[];
  runs: {
    id: string;
    trigger: string;
    source: string;
    status?: string;
    stats?: RunStats;
    error?: string | null;
  }[];
  analyses: (AnalysisRow & { id: string })[];
  lease: boolean;
  released: boolean[];
  currentSource: string | null;
}

export function memoryMarket(
  init: Partial<Pick<MemoryMarket, "config" | "keywords" | "ads" | "niches">> = {},
): MemoryMarket {
  const store: MemoryMarket = {
    config: { ...CONFIG, ...init.config },
    keywords: init.keywords ?? [],
    ads: init.ads ?? [],
    creatives: new Map(),
    niches: init.niches ?? [],
    runs: [],
    analyses: [],
    lease: false,
    released: [],
    currentSource: null,
    getConfig: () => Promise.resolve(structuredClone(store.config)),
    claim() {
      if (store.lease) return Promise.resolve(false);
      store.lease = true;
      return Promise.resolve(true);
    },
    release(allDone) {
      store.lease = false;
      store.released.push(allDone);
      return Promise.resolve();
    },
    kick: () => Promise.resolve(),
    pauseSource(until) {
      store.config.source_paused_until = until;
      return Promise.resolve();
    },
    startRun(trigger, source) {
      const id = crypto.randomUUID();
      store.runs.push({ id, trigger, source });
      store.currentSource = source;
      return Promise.resolve(id);
    },
    finishRun(id, stats, status, error) {
      Object.assign(store.runs.find((r) => r.id === id)!, { stats, status, error });
      return Promise.resolve();
    },
    dueKeywords(config, limit, source) {
      const threshold = Date.now() - config.collect_every_hours * 3_600_000;
      return Promise.resolve(
        store.keywords
          .filter((k) =>
            !k.last_collected_at || Date.parse(k.last_collected_at) < threshold || k.last_source !== source ||
            (config.run_requested_at && Date.parse(k.last_collected_at) < Date.parse(config.run_requested_at))
          )
          .slice(0, limit)
          .map(({ id, keyword, country }) => ({ id, keyword, country })),
      );
    },
    markKeyword(id, count, error, source) {
      Object.assign(store.keywords.find((k) => k.id === id)!, {
        last_collected_at: new Date().toISOString(),
        last_result_count: count,
        last_error: error,
        last_source: source,
      });
      return Promise.resolve();
    },
    findAds: (source, refs) =>
      Promise.resolve(
        structuredClone(store.ads.filter((a) => a.source === source && refs.includes(a.source_ref))),
      ),
    getAd: (id) => Promise.resolve(structuredClone(store.ads.find((a) => a.id === id) ?? null)),
    saveAd(row) {
      let ad = store.ads.find((a) => a.source === row.source && a.source_ref === row.source_ref);
      if (ad) Object.assign(ad, row);
      else {
        ad = { id: crypto.randomUUID(), creatives: [], creatives_status: "pending", ...row };
        store.ads.push(ad);
      }
      return Promise.resolve(structuredClone(ad));
    },
    setCreatives(adId, creatives, status) {
      Object.assign(store.ads.find((a) => a.id === adId)!, { creatives, creatives_status: status });
      return Promise.resolve();
    },
    adsToRecheck(config, source, limit) {
      const threshold = Date.now() - config.recheck_after_hours * 3_600_000;
      return Promise.resolve(
        structuredClone(
          store.ads.filter((a) =>
            a.source === source && !a.stopped && Date.parse(a.last_checked_at) < threshold
          )
            .slice(0, limit),
        ),
      );
    },
    markChecked(adId) {
      store.ads.find((a) => a.id === adId)!.last_checked_at = new Date().toISOString();
      return Promise.resolve();
    },
    uploadCreative(path, file) {
      store.creatives.set(path, file);
      return Promise.resolve(file.data.byteLength);
    },
    downloadCreative: (path) => Promise.resolve(store.creatives.get(path) ?? null),
    nichesDue(config, limit, source) {
      const threshold = Date.now() - config.trends_every_hours * 3_600_000;
      return Promise.resolve(
        structuredClone(
          store.niches.filter((n) =>
            !n.trends_checked_at || Date.parse(n.trends_checked_at) < threshold ||
            n.trends_signal?.source !== source
          ).slice(0, limit),
        ),
      );
    },
    nichesWithKeywords(keywords, country) {
      const wanted = keywords.map((k) => k.toLowerCase());
      return Promise.resolve(
        structuredClone(
          store.niches.filter((n) =>
            n.market === country && n.keywords.some((k) => wanted.includes(k.toLowerCase()))
          ),
        ),
      );
    },
    nicheAdsSignal(niche, days, source) {
      const keywords = niche.keywords.map((k) => k.toLowerCase());
      const measured = store.keywords.some((k) =>
        k.country === niche.market && k.last_collected_at && k.last_source === source &&
        keywords.includes(k.keyword.toLowerCase())
      );
      const rows = store.ads.filter((a) =>
        a.source === source && a.country === niche.market && a.keywords.some((k) => keywords.includes(k))
      );
      const long = rows.filter((a) => (durationDays(a.started_on, a.last_shown_on) ?? 0) >= days);
      return Promise.resolve({
        measured,
        total_ads: rows.length,
        long_running_ads: long.length,
        long_running_advertisers: new Set(long.map((a) => a.advertiser_ref ?? a.advertiser_name)).size,
        long_running_days: days,
        computed_at: new Date().toISOString(),
      });
    },
    saveNicheScore(id, patch) {
      Object.assign(store.niches.find((n) => n.id === id)!, patch);
      return Promise.resolve();
    },
    saveAnalysis(row) {
      const existing = store.analyses.find((a) => a.job_id === row.job_id);
      if (existing) {
        Object.assign(existing, row);
        return Promise.resolve(existing.id);
      }
      const id = crypto.randomUUID();
      store.analyses.push({ id, ...row });
      return Promise.resolve(id);
    },
  };
  return store;
}

/** Serves data links (the simulation's creatives) and records every download. */
export function recordingFetcher(): CreativeFetcher & { urls: string[] } {
  const urls: string[] = [];
  const fetcher = ((url: string, maxBytes: number) => {
    urls.push(url);
    const match = url.match(/^data:([^;]+);base64,(.*)$/);
    if (!match) return Promise.resolve(null);
    const binary = atob(match[2]);
    if (binary.length === 0) return Promise.resolve(null);
    if (binary.length > maxBytes) return Promise.resolve("too_large" as const);
    const data = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return Promise.resolve({ data, mimeType: match[1] });
  }) as CreativeFetcher & { urls: string[] };
  fetcher.urls = urls;
  return fetcher;
}

export function trendsSignalFixture(overrides: Partial<TrendsSignal> = {}): TrendsSignal {
  return {
    status: "ok",
    source: "simulation",
    geo: "CI",
    keywords: ["recettes rapides"],
    average: 40,
    change_pct: 20,
    points: 52,
    computed_at: new Date().toISOString(),
    ...overrides,
  };
}
