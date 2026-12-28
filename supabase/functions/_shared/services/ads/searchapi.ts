import { ServiceError } from "../types.ts";
import type { AdsAdapter, AdsSearchResult, ValidAdsSearchRequest, ValidTrendsRequest } from "./index.ts";
import {
  AD_PLATFORMS,
  type AdCreative,
  type AdMedia,
  type AdPlatform,
  type AdRecord,
  durationDays,
} from "./model.ts";
import type { TrendsResult } from "./model.ts";

// Adapter for SearchApi: ad library ("meta_ad_library" engine) and search trends ("google_trends").
// The key is the Edge Function secret SEARCHAPI_API_KEY; it is sent in the Authorization header.

const ENDPOINT = "https://www.searchapi.io/api/v1/search";
const MAX_CREATIVES = 4;
/** The trends engine's answer when a market has too few searches for the keywords. */
const NOT_ENOUGH_DATA = /doesn.t have enough data/i;

type Fetch = typeof fetch;

interface RawMedia {
  original_image_url?: string;
  resized_image_url?: string;
  video_hd_url?: string;
  video_sd_url?: string;
  video_preview_image_url?: string;
}

interface RawCard extends RawMedia {
  body?: string;
  title?: string;
  cta_text?: string;
  link_url?: string;
}

interface RawAd {
  ad_archive_id?: string | number;
  page_id?: string | number;
  page_name?: string;
  is_active?: boolean;
  start_date?: string | number;
  end_date?: string | number;
  publisher_platform?: string[];
  collation_count?: number;
  snapshot?: {
    page_name?: string;
    current_page_name?: string;
    page_id?: string | number;
    body?: { text?: string } | string;
    title?: string;
    cta_text?: string;
    link_url?: string;
    display_format?: string;
    images?: RawMedia[];
    videos?: RawMedia[];
    cards?: RawCard[];
  };
}

/** Dynamic ads carry placeholders such as "{{product.name}}": they are not real texts. */
function clean(text: string | undefined | null): string | null {
  const value = text?.trim();
  if (!value || /^\{\{[^}]+\}\}$/.test(value)) return null;
  return value;
}

/** "2026-06-22T07:00:00Z", "2026-06-22" or Unix seconds -> "2026-06-22". */
function toDate(value: string | number | undefined): string | null {
  if (value === undefined || value === null || value === "") return null;
  const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function creativesOf(snapshot: NonNullable<RawAd["snapshot"]>): AdCreative[] {
  const media: RawMedia[] = [
    ...(snapshot.videos ?? []),
    ...(snapshot.images ?? []),
    ...(snapshot.cards ?? []),
  ];
  const creatives: AdCreative[] = [];
  for (const item of media) {
    const video = item.video_sd_url || item.video_hd_url;
    const image = item.resized_image_url || item.original_image_url;
    if (video) {
      creatives.push({ kind: "video", url: video, previewUrl: item.video_preview_image_url || null });
    } else if (image) creatives.push({ kind: "image", url: image, previewUrl: null });
    if (creatives.length === MAX_CREATIVES) break;
  }
  return creatives;
}

function mediaOf(snapshot: NonNullable<RawAd["snapshot"]>, creatives: AdCreative[]): AdMedia {
  const format = snapshot.display_format?.toUpperCase();
  if (format === "VIDEO" || creatives.some((c) => c.kind === "video")) return "video";
  if (format === "CAROUSEL" || (snapshot.cards?.length ?? 0) > 1) return "carousel";
  return creatives.length > 0 ? "image" : "text";
}

function platformsOf(values: string[] | undefined): AdPlatform[] {
  const known = new Set<string>(AD_PLATFORMS);
  return [...new Set((values ?? []).map((p) => p.toLowerCase()).filter((p) => known.has(p)))] as AdPlatform[];
}

export function toAdRecord(raw: RawAd): AdRecord | null {
  if (raw.ad_archive_id === undefined || raw.ad_archive_id === null) return null;
  const ref = String(raw.ad_archive_id);
  const snapshot = raw.snapshot ?? {};
  const card = snapshot.cards?.[0];
  const body = typeof snapshot.body === "string" ? snapshot.body : snapshot.body?.text;
  const creatives = creativesOf(snapshot);
  const startedOn = toDate(raw.start_date);
  const lastShownOn = toDate(raw.end_date);
  const advertiserRef = raw.page_id ?? snapshot.page_id;
  return {
    ref,
    advertiser: {
      name: clean(raw.page_name) ?? clean(snapshot.page_name) ?? clean(snapshot.current_page_name) ??
        "Annonceur",
      ref: advertiserRef === undefined ? null : String(advertiserRef),
    },
    text: clean(body) ?? clean(card?.body),
    title: clean(snapshot.title) ?? clean(card?.title),
    ctaText: clean(snapshot.cta_text) ?? clean(card?.cta_text),
    creatives,
    media: mediaOf(snapshot, creatives),
    startedOn,
    lastShownOn,
    running: typeof raw.is_active === "boolean" ? raw.is_active : null,
    durationDays: durationDays(startedOn, lastShownOn),
    variants: Number.isInteger(raw.collation_count) && raw.collation_count! >= 1
      ? raw.collation_count!
      : null,
    platforms: platformsOf(raw.publisher_platform),
    landingUrl: clean(snapshot.link_url) ?? clean(card?.link_url),
    sourceUrl: `https://www.facebook.com/ads/library/?id=${encodeURIComponent(ref)}`,
  };
}

export function createSearchApiAdapter(options: { apiKey?: string; fetch?: Fetch } = {}): AdsAdapter {
  const doFetch = options.fetch ?? fetch;

  async function call(params: Record<string, string>): Promise<Record<string, unknown>> {
    const key = options.apiKey ?? Deno.env.get("SEARCHAPI_API_KEY");
    if (!key) throw new ServiceError("service_unavailable", false, "SEARCHAPI_API_KEY is not set");
    let response: Response;
    try {
      // POST keeps long pagination tokens out of the URL (the source documents 413/414 otherwise).
      response = await doFetch(ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(45_000),
      });
    } catch (error) {
      throw new ServiceError("service_unavailable", true, `ads source unreachable: ${error}`);
    }
    const body = await response.json().catch(() => null) as Record<string, unknown> | null;
    if (response.status === 401 || response.status === 403) {
      throw new ServiceError("service_unavailable", false, `ads source refused the key (${response.status})`);
    }
    if (response.status === 429) {
      throw new ServiceError("rate_limited", true, "ads source refuses more requests (429)");
    }
    if (response.status >= 500) {
      throw new ServiceError("service_unavailable", true, `ads source error ${response.status}`);
    }
    if (!response.ok || !body) {
      throw new ServiceError(
        "invalid_request",
        false,
        `ads source rejected the request (${response.status})`,
      );
    }
    if (typeof body.error === "string") {
      throw new ServiceError("service_failed", true, `ads source error: ${body.error}`);
    }
    return body;
  }

  async function search(request: ValidAdsSearchRequest): Promise<AdsSearchResult> {
    const body = await call({
      engine: "meta_ad_library",
      q: request.query,
      country: request.country,
      active_status: request.status,
      ad_type: "all",
      media_type: "all",
      ...(request.pageToken ? { next_page_token: request.pageToken } : {}),
    });
    const ads = (Array.isArray(body.ads) ? body.ads as RawAd[] : []).map(toAdRecord).filter((
      a,
    ): a is AdRecord => a !== null);
    const pagination = body.pagination as { next_page_token?: string } | undefined;
    return { ads, nextPageToken: pagination?.next_page_token || null };
  }

  return {
    // References are the ad library's own IDs: any adapter of the same library shares this key.
    sourceKey: "ad_library",
    search,
    async findByRef(ref, country) {
      // The details engine of this source only returns transparency data, not the ad itself:
      // the ad is looked up by its library ID in the ordinary search.
      const { ads } = await search(
        { query: ref, country: country ?? "ALL", status: "all" } as ValidAdsSearchRequest,
      );
      return ads.find((ad) => ad.ref === ref) ?? null;
    },
    refFromUrl(input) {
      const text = input.trim();
      if (/^\d{6,25}$/.test(text)) return text;
      try {
        const url = new URL(text);
        const id = url.searchParams.get("id");
        if (
          /(^|\.)facebook\.com$/.test(url.hostname) && url.pathname.includes("/ads/library") && id &&
          /^\d{6,25}$/.test(id)
        ) {
          return id;
        }
      } catch {
        // Not a link.
      }
      return null;
    },
    async searchTrends(request: ValidTrendsRequest): Promise<TrendsResult> {
      let body: Record<string, unknown>;
      try {
        body = await call({
          engine: "google_trends",
          data_type: "TIMESERIES",
          q: request.keywords.join(","),
          // Always the targeted market: without geo the source answers for the whole world.
          geo: request.geo,
          time: { "3m": "today 3-m", "12m": "today 12-m", "5y": "today 5-y" }[request.period],
          tz: "0",
        });
      } catch (error) {
        // Too few searches in this market for these keywords: an answer with nothing to read, not a
        // failure. The niche then says « trop peu de recherches » instead of « pas encore mesurées ».
        if (error instanceof ServiceError && NOT_ENOUGH_DATA.test(error.message)) {
          return { geo: request.geo, points: [] };
        }
        throw error;
      }
      const interest = body.interest_over_time as
        | {
          timeline_data?: { timestamp?: string; values?: { query?: string; extracted_value?: number }[] }[];
        }
        | undefined;
      const points = (interest?.timeline_data ?? []).flatMap((item) => {
        const seconds = Number(item.timestamp);
        if (!Number.isFinite(seconds)) return [];
        const values: Record<string, number> = {};
        for (const value of item.values ?? []) {
          if (value.query && typeof value.extracted_value === "number") {
            values[value.query] = value.extracted_value;
          }
        }
        return [{ date: new Date(seconds * 1000).toISOString().slice(0, 10), values }];
      });
      return { geo: request.geo, points };
    },
  };
}
