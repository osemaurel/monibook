import { useQuery } from "@tanstack/react-query";
import type { Tables } from "@/lib/database.types";
import { formatDate } from "@/lib/format";
import { supabase } from "@/lib/supabase";

/** A creative of a collected ad, copied into our storage (the source's links expire). */
export interface StoredCreative {
  kind: "image" | "video" | "video_preview";
  path: string;
  bytes: number;
  mime: string;
}

/** A collected ad, in Monibook's own words. */
export interface Ad {
  id: string;
  source: string;
  advertiser: string;
  text: string | null;
  title: string | null;
  ctaText: string | null;
  landingUrl: string | null;
  sourceUrl: string | null;
  platforms: string[];
  media: string;
  variants: number | null;
  startedOn: string | null;
  lastShownOn: string | null;
  lastSeenActiveAt: string | null;
  stopped: boolean;
  durationDays: number | null;
  country: string | null;
  creatives: StoredCreative[];
}

export const AD_COLUMNS =
  "id, source, advertiser_name, body, title, cta_text, landing_url, source_url, platforms, media, variants, started_on, last_shown_on, last_seen_active_at, stopped, duration_days, country, creatives";

type AdRow = Pick<
  Tables<"ad_overview">,
  | "id"
  | "source"
  | "advertiser_name"
  | "body"
  | "title"
  | "cta_text"
  | "landing_url"
  | "source_url"
  | "platforms"
  | "media"
  | "variants"
  | "started_on"
  | "last_shown_on"
  | "last_seen_active_at"
  | "stopped"
  | "duration_days"
  | "country"
  | "creatives"
>;

export function toAd(row: AdRow): Ad {
  return {
    id: row.id ?? "",
    source: row.source ?? "",
    advertiser: row.advertiser_name ?? "Annonceur",
    text: row.body,
    title: row.title,
    ctaText: row.cta_text,
    landingUrl: row.landing_url,
    sourceUrl: row.source_url,
    platforms: row.platforms ?? [],
    media: row.media ?? "image",
    variants: row.variants,
    startedOn: row.started_on,
    lastShownOn: row.last_shown_on,
    lastSeenActiveAt: row.last_seen_active_at,
    stopped: row.stopped ?? false,
    durationDays: row.duration_days,
    country: row.country,
    creatives: Array.isArray(row.creatives) ? (row.creatives as unknown as StoredCreative[]) : [],
  };
}

/** Ads of the development source: shown, but always labelled as a demonstration. */
export const DEMO_SOURCE = "simulation";
export const isDemoSource = (source: string | null | undefined) => source === DEMO_SOURCE;

export const PLATFORM_LABELS: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  messenger: "Messenger",
  audience_network: "Audience Network",
  threads: "Threads",
  whatsapp: "WhatsApp",
};

export const MEDIA_LABELS: Record<string, string> = {
  image: "Image",
  video: "Vidéo",
  carousel: "Carrousel",
  text: "Texte",
};

/** What we know of the delivery: never « active » without having seen it running. */
export function deliveryStatus(ad: { stopped: boolean | null; lastSeenActiveAt: string | null }): string {
  if (ad.stopped) return "Diffusion arrêtée";
  if (ad.lastSeenActiveAt) return `Vue active le ${formatDate(ad.lastSeenActiveAt)}`;
  return "Statut de diffusion inconnu";
}

/** From the first to the last day of delivery reported by the source, never up to today. */
export function deliveryPeriod(ad: {
  startedOn: string | null;
  lastShownOn: string | null;
  durationDays: number | null;
}): string {
  if (ad.durationDays !== null && ad.startedOn && ad.lastShownOn) {
    const days = `${ad.durationDays} ${ad.durationDays > 1 ? "jours" : "jour"}`;
    return `${days} de diffusion, du ${formatDate(ad.startedOn)} au ${formatDate(ad.lastShownOn)}`;
  }
  if (ad.startedOn) return `Première diffusion le ${formatDate(ad.startedOn)}, date de fin inconnue`;
  return "Dates de diffusion inconnues";
}

/** The picture the screens show: an image of the ad, or the preview image of its video. */
export function previewCreative(creatives: StoredCreative[]): StoredCreative | null {
  return creatives.find((c) => c.kind === "image" || c.kind === "video_preview") ?? null;
}

/** Source of the latest collection: lists only show its ads, so a demonstration never mixes with real ads. */
export function useCurrentAdSource() {
  return useQuery({
    queryKey: ["ad-source"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("current_ad_source");
      if (error) throw error;
      return (data as string | null) ?? null;
    },
  });
}
