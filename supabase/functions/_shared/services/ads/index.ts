import { z } from "../../deps.ts";
import { parseRequest, selectAdapter } from "../types.ts";
import type { AdRecord, TrendsResult } from "./model.ts";
import { createSearchApiAdapter } from "./searchapi.ts";
import { createSimulatedAdsAdapter } from "./simulation.ts";

export type { AdCreative, AdMedia, AdPlatform, AdRecord, TrendPoint, TrendsResult } from "./model.ts";
export { durationDays } from "./model.ts";

const Country = z.string().regex(/^[A-Z]{2}$/);

/** Ads published in the ad library of a country ('ALL': the whole library), for a keyword. */
export const AdsSearchRequest = z.object({
  query: z.string().trim().min(1).max(200),
  country: z.string().regex(/^([A-Z]{2}|ALL)$/),
  status: z.enum(["active", "inactive", "all"]).default("all"),
  pageToken: z.string().max(20_000).optional(),
});
export type AdsSearchRequest = z.input<typeof AdsSearchRequest>;
export type ValidAdsSearchRequest = z.output<typeof AdsSearchRequest>;

/** Search interest of a market. The market is mandatory: never a worldwide or default region. */
export const TrendsRequest = z.object({
  keywords: z.array(z.string().trim().min(1).max(100)).min(1).max(5),
  geo: Country,
  period: z.enum(["3m", "12m", "5y"]).default("12m"),
});
export type TrendsRequest = z.input<typeof TrendsRequest>;
export type ValidTrendsRequest = z.output<typeof TrendsRequest>;

export interface AdsSearchResult {
  ads: AdRecord[];
  nextPageToken: string | null;
}

export interface AdsAdapter {
  /** Short stable name stored with each ad, so references of different sources never collide. */
  readonly sourceKey: string;
  search(request: ValidAdsSearchRequest): Promise<AdsSearchResult>;
  /** One ad by the source's reference; null when the source does not return it. */
  findByRef(ref: string, country: string | null): Promise<AdRecord | null>;
  /** The reference contained in a public link of an ad (or the bare reference), or null. */
  refFromUrl(input: string): string | null;
  searchTrends(request: ValidTrendsRequest): Promise<TrendsResult>;
}

export interface AdsService {
  readonly sourceKey: string;
  search(request: AdsSearchRequest): Promise<AdsSearchResult>;
  findByRef(ref: string, country?: string | null): Promise<AdRecord | null>;
  refFromUrl(input: string): string | null;
  searchTrends(request: TrendsRequest): Promise<TrendsResult>;
}

const adapters: Record<string, () => AdsAdapter> = {
  simulation: createSimulatedAdsAdapter,
  searchapi: () => createSearchApiAdapter(),
};

export const ADS_ADAPTERS = Object.keys(adapters);

/** Ad library and market search trends, behind one adapter chosen in settings. */
export function createAdsService(providerName: string | undefined): AdsService {
  const adapter = () => selectAdapter("ads", adapters, providerName);
  return {
    get sourceKey() {
      return adapter().sourceKey;
    },
    async search(request) {
      return await adapter().search(parseRequest(AdsSearchRequest, request));
    },
    async findByRef(ref, country = null) {
      return await adapter().findByRef(ref, country);
    },
    refFromUrl(input) {
      return adapter().refFromUrl(input);
    },
    async searchTrends(request) {
      return await adapter().searchTrends(parseRequest(TrendsRequest, request));
    },
  };
}
