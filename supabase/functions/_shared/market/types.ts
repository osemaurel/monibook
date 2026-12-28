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
}

export interface WatchKeyword {
  id: string;
  keyword: string;
  country: string;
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
  keywords: string[];
  creatives: StoredCreative[];
  creatives_status: CreativesStatus;
  last_checked_at: string;
}

export type AdRow = Omit<StoredAd, "id" | "creatives" | "creatives_status">;

export interface NicheRow {
  id: string;
  name: string;
  market: string;
  keywords: string[];
  trends_signal: TrendsSignal | null;
  trends_checked_at: string | null;
}

export interface AdsSignal {
  /** False until a collection covered at least one keyword of the niche in its market. */
  measured: boolean;
  total_ads: number;
  long_running_ads: number;
  long_running_advertisers: number;
  long_running_days: number;
  computed_at: string;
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
  source: "ads" | "trends";
  /** Points this source brings (out of 50), or null when it is still to be analysed. */
  points: number | null;
  text: string;
}

export interface RunStats {
  keywords_collected: number;
  ads_new: number;
  ads_updated: number;
  ads_rechecked: number;
  creatives_copied: number;
  creatives_failed: number;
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
  /** Trends never measured by this source, or measured too long ago. */
  nichesDue(config: WatchConfig, limit: number, source: string): Promise<NicheRow[]>;
  nichesWithKeywords(keywords: string[], country: string): Promise<NicheRow[]>;
  /**
   * Counts on the ads of this source for the niche's keywords and market; measured=false until this
   * source collected one of them.
   */
  nicheAdsSignal(niche: NicheRow, longRunningDays: number, source: string): Promise<AdsSignal>;
  saveNicheScore(id: string, patch: {
    ads_signal: AdsSignal;
    trends_signal: TrendsSignal | null;
    trends_checked_at?: string;
    score: number | null;
    score_reasons: ScoreReason[];
    missing_sources: string[];
  }): Promise<void>;
  saveAnalysis(row: AnalysisRow): Promise<string>;
}
