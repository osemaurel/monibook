import type { CreativeFetcher } from "../_shared/market/ads.ts";
import { watchSignalOf } from "../_shared/market/store.ts";
import type {
  AdSorting,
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
import { createTextService, type TextService } from "../_shared/services/text/index.ts";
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

/** An ad as the memory store keeps it: the sorting columns too. */
export type MemoryAd = StoredAd & Partial<Omit<AdSorting, "id">> & {
  classified_at?: string | null;
  sort_attempts?: number;
};

export type MemoryNiche = NicheRow & {
  dismissed: boolean;
  score: number | null;
  score_reasons: ScoreReason[];
  missing_sources: string[];
};

export interface MemoryMarket extends MarketStore {
  config: WatchConfig;
  keywords: (WatchKeyword & {
    last_collected_at: string | null;
    last_result_count: number | null;
    last_error: string | null;
    last_source?: string | null;
  })[];
  ads: MemoryAd[];
  creatives: Map<string, BinaryFile>;
  niches: MemoryNiche[];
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
    pauseSorting(until) {
      store.config.sort_paused_until = until;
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
          .map(({ id, keyword, country, market, kind }) => ({ id, keyword, country, market, kind })),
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
    adsToSort(source, limit) {
      return Promise.resolve(
        store.ads
          .filter((a) => a.source === source && a.market && !a.classified_at && (a.sort_attempts ?? 0) < 3)
          .slice(0, limit)
          .map((a) => ({
            id: a.id,
            advertiser_name: a.advertiser_name,
            body: a.body,
            title: a.title,
            cta_text: a.cta_text,
            landing_url: a.landing_url,
            market: a.market,
            kind: a.kind,
          })),
      );
    },
    saveSorting(results) {
      for (const { id, ...patch } of results) {
        Object.assign(store.ads.find((a) => a.id === id)!, patch, { classified_at: new Date().toISOString() });
      }
      return Promise.resolve();
    },
    sortFailed(ids) {
      for (const ad of store.ads.filter((a) => ids.includes(a.id))) ad.sort_attempts = (ad.sort_attempts ?? 0) + 1;
      return Promise.resolve();
    },
    watchNiches: () => Promise.resolve(structuredClone(store.niches)),
    proposeNiche(niche) {
      const id = crypto.randomUUID();
      store.niches.push({
        id,
        ...niche,
        published: false,
        dismissed: false,
        watch_signal: null,
        trends_signal: null,
        trends_checked_at: null,
        scored_at: null,
        score: null,
        score_reasons: [],
        missing_sources: ["trends"],
      });
      return Promise.resolve(id);
    },
    nicheWatchSignal(nicheId, days, source, activeSince) {
      const rows = store.ads
        .filter((a) =>
          a.niche_id === nicheId && a.source === source && a.relevant === true && !a.stopped &&
          !!a.last_seen_active_at && a.last_seen_active_at >= activeSince
        )
        .map((a) => ({
          advertiser_ref: a.advertiser_ref,
          advertiser_name: a.advertiser_name,
          duration_days: durationDays(a.started_on, a.last_shown_on),
          started_on: a.started_on,
          product_type: a.product_type ?? null,
          price_fcfa: a.price_fcfa ?? null,
        }));
      return Promise.resolve(watchSignalOf(rows, days, new Date().toISOString()));
    },
    saveNicheScore(id, patch) {
      Object.assign(store.niches.find((n) => n.id === id)!, patch, { scored_at: new Date().toISOString() });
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

/** What the fake sorter reads of each ad of the prompt. */
export interface PromptAd {
  n: number;
  advertiser: string;
  text: string;
}

/**
 * A text service that sorts like the model would, from a rule: the real JSON path (schema, checks) runs,
 * only the answer is decided here. Niche names not listed as existing are described as new.
 */
export function sortingText(
  decide: (ad: PromptAd) => { relevant: boolean; niche?: string | null; product_type?: string | null; price_fcfa?: number | null },
  calls: string[] = [],
): TextService {
  return createTextService("fake", {
    fake: () => ({
      generate(request) {
        calls.push(request.prompt);
        const existing = new Set(
          [...request.prompt.matchAll(/^Niches existantes — [^:]+ : (.*)$/gm)].flatMap((m) => m[1].split(" ; ")),
        );
        const ads = request.prompt.split(/\n\n(?=#\d+\n)/).flatMap((block) => {
          const n = block.match(/^#(\d+)\n/);
          if (!n) return [];
          return [{
            n: Number(n[1]),
            advertiser: block.match(/^Annonceur : (.*)$/m)?.[1] ?? "",
            text: block.match(/^Texte : (.*)$/m)?.[1] ?? "",
          }];
        });
        const answers = ads.map((ad) => {
          const d = decide(ad);
          return {
            n: ad.n,
            relevant: d.relevant,
            niche: d.relevant ? d.niche ?? null : null,
            product_type: d.relevant ? d.product_type ?? "formation" : null,
            price_fcfa: d.relevant ? d.price_fcfa ?? null : null,
          };
        });
        const fresh = [...new Set(answers.map((a) => a.niche).filter((n): n is string => !!n && !existing.has(n)))];
        return Promise.resolve({
          text: JSON.stringify({
            ads: answers,
            new_niches: fresh.map((name) => ({ name, language: "fr", keywords: [name.toLowerCase()] })),
          }),
        });
      },
    }),
  });
}
