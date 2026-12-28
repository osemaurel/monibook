import type { AdRecord } from "../services/ads/index.ts";
import type { BinaryFile } from "../services/types.ts";
import type { AdKind, AdRow, CreativesStatus, MarketGroup, MarketStore, StoredAd, StoredCreative } from "./types.ts";

const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

function laterDate(a: string | null | undefined, b: string | null | undefined): string | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return a > b ? a : b;
}

/**
 * What we store about an ad after a new observation. The status is never guessed: an ad seen running
 * gets « vue active le … » (last_seen_active_at); one the source says stopped is marked stopped; an
 * observation that says neither changes neither.
 */
export function mergeAd(
  existing: StoredAd | null,
  record: AdRecord,
  context: {
    source: string;
    observedAt: string;
    country: string | null;
    keyword: string | null;
    /** Market and kind of the keyword that found it; the first one stays. */
    market: MarketGroup | null;
    kind: AdKind | null;
  },
): AdRow {
  const keywords = new Set(existing?.keywords ?? []);
  if (context.keyword) keywords.add(context.keyword.trim().toLowerCase());
  return {
    source: context.source,
    source_ref: record.ref,
    advertiser_name: record.advertiser.name,
    advertiser_ref: record.advertiser.ref ?? existing?.advertiser_ref ?? null,
    body: record.text ?? existing?.body ?? null,
    title: record.title ?? existing?.title ?? null,
    cta_text: record.ctaText ?? existing?.cta_text ?? null,
    landing_url: record.landingUrl ?? existing?.landing_url ?? null,
    source_url: record.sourceUrl ?? existing?.source_url ?? null,
    platforms: record.platforms.length > 0 ? record.platforms : existing?.platforms ?? [],
    media: record.media,
    variants: record.variants ?? existing?.variants ?? null,
    started_on: record.startedOn ?? existing?.started_on ?? null,
    last_shown_on: laterDate(existing?.last_shown_on, record.lastShownOn),
    last_seen_active_at: record.running === true ? context.observedAt : existing?.last_seen_active_at ?? null,
    stopped: record.running === false ? true : record.running === true ? false : existing?.stopped ?? false,
    country: existing?.country ?? context.country,
    market: existing?.market ?? context.market,
    kind: existing?.kind ?? context.kind,
    keywords: [...keywords],
    last_checked_at: context.observedAt,
  };
}

export type CreativeFetcher = (url: string, maxBytes: number) => Promise<BinaryFile | "too_large" | null>;

/** Downloads a creative from the source's link, refusing anything larger than maxBytes. */
export const fetchCreative: CreativeFetcher = async (url, maxBytes) => {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok || !response.body) return null;
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > maxBytes) {
      await response.body.cancel();
      return "too_large";
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    for await (const chunk of response.body) {
      total += chunk.byteLength;
      if (total > maxBytes) return "too_large";
      chunks.push(chunk);
    }
    if (total === 0) return null;
    const data = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      data.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const mimeType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    return { data, mimeType };
  } catch {
    return null;
  }
};

/**
 * Copies the creatives of an ad into our storage at once: the source's links expire. A video is kept
 * only under the size bound; its preview image always is.
 */
export async function copyCreatives(
  ad: StoredAd,
  record: AdRecord,
  deps: { store: MarketStore; fetchCreative: CreativeFetcher; videoMaxMb: number },
): Promise<{ copied: number; failed: number }> {
  // Copied, or partly copied on purpose (video over the bound): nothing to download again.
  if (ad.creatives_status === "copied" || ad.creatives_status === "partial") return { copied: 0, failed: 0 };
  if (record.creatives.length === 0) {
    await deps.store.setCreatives(ad.id, [], "none");
    return { copied: 0, failed: 0 };
  }
  const stored: StoredCreative[] = [];
  let failed = 0;
  let skippedVideo = false;

  const keep = async (url: string, kind: StoredCreative["kind"], index: number, maxBytes: number) => {
    const file = await deps.fetchCreative(url, maxBytes);
    if (file === "too_large") return "too_large" as const;
    const extension = file ? EXTENSIONS[file.mimeType] : undefined;
    const expected = kind === "video"
      ? file?.mimeType.startsWith("video/")
      : file?.mimeType.startsWith("image/");
    if (!file || !extension || !expected) {
      failed++;
      return null;
    }
    const path = `${ad.id}/${index}-${kind}.${extension}`;
    const bytes = await deps.store.uploadCreative(path, file);
    stored.push({ kind, path, bytes, mime: file.mimeType });
    return path;
  };

  for (const [index, creative] of record.creatives.entries()) {
    if (creative.kind === "image") {
      await keep(creative.url, "image", index, IMAGE_MAX_BYTES);
      continue;
    }
    if (creative.previewUrl) await keep(creative.previewUrl, "video_preview", index, IMAGE_MAX_BYTES);
    if (deps.videoMaxMb > 0) {
      const result = await keep(creative.url, "video", index, deps.videoMaxMb * 1024 * 1024);
      if (result === "too_large") skippedVideo = true;
    } else skippedVideo = true;
  }

  const status: CreativesStatus = stored.length === 0
    ? "failed"
    : failed > 0 || skippedVideo
    ? "partial"
    : "copied";
  await deps.store.setCreatives(ad.id, stored, status);
  return { copied: stored.length, failed };
}
