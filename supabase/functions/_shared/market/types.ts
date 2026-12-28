import type { AdMedia, AdPlatform } from "../services/ads/index.ts";
import type { BinaryFile } from "../services/types.ts";

/** Bounds piloted from the admin (table market_watch_config). */
export interface WatchConfig {
  enabled: boolean;
  collect_every_hours: number;
  max_ads_per_keyword: number;
  max_pages_per_keyword: number;
  recheck_after_hours: number;
  recheck_batch: number;
  long_running_days: number;
  video_max_mb: number;
  trends_every_hours: number;
  run_requested_at: string | null;
  /** Set when the source refused more requests: no run before then, unless an admin asks for one. */
  source_paused_until?: string | null;
  /** Set when the text service could not sort: no sorting before then. */
  sort_paused_until?: string | null;
}

export const MARKET_GROUPS = ["fr_africa", "en_africa", "international"] as const;
export type MarketGroup = (typeof MARKET_GROUPS)[number];
export const AD_KINDS = ["digital", "saas"] as const;
export type AdKind = (typeof AD_KINDS)[number];
export const PRODUCT_TYPES = ["ebook", "formation", "coaching", "template", "logiciel", "abonnement", "autre"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export interface WatchKeyword {
  id: string;
  keyword: string;
  /** A country, or 'ALL' for the whole library. */
  country: string;
  /** Given to the ads the keyword finds. */
  market: MarketGroup | null;
  kind: AdKind;
}

export interface StoredCreative {
  kind: "image" | "video" | "video_preview";
  path: string;
  bytes: number;
  mime: string;
}

export type CreativesStatus = "pending" | "copied" | "partial" | "failed" | "none";

/** A row of the ads table. */
export interface StoredAd {
  id: string;
  source: string;
  source_ref: string;
  advertiser_name: string;
  advertiser_ref: string | null;
  body: string | null;
  title: string | null;
  cta_text: string | null;
  landing_url: string | null;
  source_url: string | null;
  platforms: AdPlatform[];
  media: AdMedia;
  variants: number | null;
  started_on: string | null;
  last_shown_on: string | null;
  last_seen_active_at: string | null;
  stopped: boolean;
  country: string | null;
  market: MarketGroup | null;
  kind: AdKind | null;
  keywords: string[];
  creatives: StoredCreative[];
  creatives_status: CreativesStatus;
  last_checked_at: string;
}

export type AdRow = Omit<StoredAd, "id" | "creatives" | "creatives_status">;

/** A niche found in the watch: proposed by the sorting step, published by an admin. */
export interface NicheRow {
  id: string;
  name: string;
  market_group: MarketGroup;
  /** Country its search trends are measured in. */
  market: string;
  language: "fr" | "en";
  /** Searches whose trend is measured. */
  keywords: string[];
  published: boolean;
  watch_signal: WatchSignal | null;
  trends_signal: TrendsSignal | null;
  trends_checked_at: string | null;
  scored_at: string | null;
}

/** Measured on the ads of the niche that were seen running lately. */
export interface WatchSignal {
  /** Advertisers with at least one of those ads. */
  advertisers: number;
  ads: number;
  /** Delivered for `long_running_days` days or more. */
  long_running_ads: number;
  long_running_advertisers: number;
  long_running_days: number;
  /** First delivered in the last 30 days. */
  new_ads_30d: number;
  /** Ads per kind of product. */
  product_types: Partial<Record<ProductType, number>>;
  /** Prices the ads state in FCFA; null when none does. */
  price_min_fcfa: number | null;
  price_max_fcfa: number | null;
  measured_at: string;
}

export interface TrendsSignal {
  status: "ok" | "insufficient" | "error";
  /** Source that measured it: a signal of another source never counts. */
  source: string;
  geo: string;
  keywords: string[];
  /** Mean relative interest over the period, 0-100. */
  average: number | null;
  /** Change between the first and the last quarter of the period, in percent. */
  change_pct: number | null;
  points: number;
  computed_at: string;
}

export interface ScoreReason {
  source: "advertisers" | "durable" | "momentum" | "trends";
  /** Points this indicator brings (out of 25), or null when it does not count (yet). */
  points: number | null;
  text: string;
}

/** What the sorting step decided about one ad. */
export interface AdSorting {
  id: string;
  relevant: boolean;
  niche_id: string | null;
  product_type: ProductType | null;
  price_fcfa: number | null;
}

/** What the sorting step reads of an ad. */
export interface AdToSort {
  id: string;
  advertiser_name: string;
  body: string | null;
  title: string | null;
  cta_text: string | null;
  landing_url: string | null;
  market: MarketGroup | null;
  kind: AdKind | null;
}

export interface RunStats {
  keywords_collected: number;
  ads_new: number;
  ads_updated: number;
  ads_rechecked: number;
  creatives_copied: number;
  creatives_failed: number;
  ads_sorted: number;
  niches_proposed: number;
  niches_refreshed: number;
}

export interface AnalysisRow {
  user_id: string;
  project_id: string;
  job_id: string;
  source_kind: "link" | "upload" | "stored";
  ad_id: string | null;
  source_url: string | null;
  creative_bucket: "assets" | "ad-creatives" | null;
  creative_path: string | null;
  advertiser_name: string | null;
  started_on: string | null;
  last_shown_on: string | null;
  stopped: boolean | null;
  last_seen_active_at: string | null;
  duration_days: number | null;
  report: Record<string, unknown>;
}

export interface MarketStore {
  getConfig(): Promise<WatchConfig>;
  /** Takes the single-worker lease; false when another worker holds it. */
  claim(seconds: number): Promise<boolean>;
  release(allDone: boolean): Promise<void>;
  /** Asks the scheduler to start another worker now (the work was not finished). */
  kick(): Promise<void>;
  /** No run before this time (the source refused more requests). */
  pauseSource(until: string): Promise<void>;
  /** No sorting before this time (the text service could not answer). */
  pauseSorting(until: string): Promise<void>;
  /** Also records the source in use, so the screens only list its ads. */
  startRun(trigger: "schedule" | "admin", source: string): Promise<string>;
  finishRun(
    id: string,
    stats: RunStats,
    status: "done" | "partial" | "failed",
    error: string | null,
  ): Promise<void>;
  /** Never collected by this source, collected too long ago, or before an admin request. */
  dueKeywords(config: WatchConfig, limit: number, source: string): Promise<WatchKeyword[]>;
  markKeyword(id: string, resultCount: number, error: string | null, source: string): Promise<void>;
  findAds(source: string, refs: string[]): Promise<StoredAd[]>;
  getAd(id: string): Promise<StoredAd | null>;
  /** Inserts or updates by (source, source_ref). */
  saveAd(row: AdRow): Promise<StoredAd>;
  setCreatives(adId: string, creatives: StoredCreative[], status: CreativesStatus): Promise<void>;
  adsToRecheck(config: WatchConfig, source: string, limit: number): Promise<StoredAd[]>;
  markChecked(adId: string): Promise<void>;
  uploadCreative(path: string, file: BinaryFile): Promise<number>;
  downloadCreative(path: string): Promise<BinaryFile | null>;
  /** Unsorted ads of this source (each gets a few attempts), oldest first. */
  adsToSort(source: string, limit: number): Promise<AdToSort[]>;
  saveSorting(results: AdSorting[]): Promise<void>;
  /** The sorting failed for these ads: one attempt less. */
  sortFailed(ids: string[]): Promise<void>;
  /** The niches of the watch, dismissed ones included (they are never proposed again). */
  watchNiches(): Promise<(NicheRow & { dismissed: boolean })[]>;
  /** A niche the sorting step found: not published until an admin validates it. */
  proposeNiche(niche: Pick<NicheRow, "name" | "market_group" | "market" | "language" | "keywords">): Promise<string>;
  /** Counts on the relevant ads of this source in the niche seen running since `activeSince`. */
  nicheWatchSignal(nicheId: string, longRunningDays: number, source: string, activeSince: string): Promise<WatchSignal>;
  saveNicheScore(id: string, patch: {
    watch_signal: WatchSignal;
    trends_signal: TrendsSignal | null;
    trends_checked_at?: string;
    score: number | null;
    score_reasons: ScoreReason[];
    missing_sources: string[];
  }): Promise<void>;
  saveAnalysis(row: AnalysisRow): Promise<string>;
}
