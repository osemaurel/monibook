import { useQuery } from "@tanstack/react-query";
import type { Tables } from "@/lib/database.types";
import { formatDate } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { isMarketGroup, type MarketGroup } from "./markets";

/** A creative of a collected ad, copied into our storage (the source's links expire). */
export interface StoredCreative {
  kind: "image" | "video" | "video_preview";
  path: string;
  bytes: number;
  mime: string;
}

/** What the watch looks for: digital products, or software sold as a subscription. */
export const AD_KINDS = { digital: "Produits digitaux", saas: "SaaS" } as const;
export type AdKind = keyof typeof AD_KINDS;

export const PRODUCT_TYPES = {
  ebook: "Ebook",
  formation: "Formation",
  coaching: "Coaching",
  template: "Modèle",
  logiciel: "Logiciel",
  abonnement: "Abonnement",
  autre: "Autre",
} as const;
export type ProductType = keyof typeof PRODUCT_TYPES;

/** A collected ad, in Monibook's own words. */
export interface Ad {
  id: string;
  source: string;
  advertiser: string;
  advertiserRef: string | null;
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
  /** Market of the keyword that found it. */
  market: MarketGroup | null;
  kind: AdKind | null;
  nicheId: string | null;
  productType: ProductType | null;
  /** Only a price the ad states in FCFA. */
  priceFcfa: number | null;
}

export const AD_COLUMNS =
  "id, source, advertiser_name, advertiser_ref, market, kind, niche_id, product_type, price_fcfa, body, title, cta_text, landing_url, source_url, platforms, media, variants, started_on, last_shown_on, last_seen_active_at, stopped, duration_days, country, creatives";

type AdRow = Pick<
  Tables<"ad_overview">,
  | "id"
  | "source"
  | "advertiser_name"
  | "advertiser_ref"
  | "market"
  | "kind"
  | "niche_id"
  | "product_type"
  | "price_fcfa"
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
    advertiserRef: row.advertiser_ref,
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
    market: isMarketGroup(row.market) ? row.market : null,
    kind: row.kind === "digital" || row.kind === "saas" ? row.kind : null,
    nicheId: row.niche_id,
    productType: row.product_type && row.product_type in PRODUCT_TYPES ? (row.product_type as ProductType) : null,
    priceFcfa: row.price_fcfa,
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
