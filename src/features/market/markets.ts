/**
 * Markets of the watch and of the niches: groups of countries. The ads of a market are those its target
 * keywords find (the shops of the sales platforms used there).
 */
export const MARKET_GROUPS = {
  fr_africa: "Afrique francophone",
  en_africa: "Afrique anglophone",
  international: "International",
} as const;

export type MarketGroup = keyof typeof MARKET_GROUPS;
export const MARKET_GROUP_KEYS = Object.keys(MARKET_GROUPS) as MarketGroup[];

export function isMarketGroup(value: unknown): value is MarketGroup {
  return typeof value === "string" && value in MARKET_GROUPS;
}

/** Markets Monibook targets, by ISO code. Same list as the server (_shared/market/countries.ts). */
export const MARKETS: Record<string, string> = {
  CI: "Côte d'Ivoire",
  SN: "Sénégal",
  CM: "Cameroun",
  BJ: "Bénin",
  TG: "Togo",
  BF: "Burkina Faso",
  ML: "Mali",
  GN: "Guinée",
  NE: "Niger",
  GA: "Gabon",
  CG: "Congo",
  CD: "RD Congo",
  MG: "Madagascar",
  MA: "Maroc",
  TN: "Tunisie",
  DZ: "Algérie",
  FR: "France",
  BE: "Belgique",
  CH: "Suisse",
  CA: "Canada",
};

export const MARKET_CODES = Object.keys(MARKETS);

export function marketName(code: string): string {
  return MARKETS[code] ?? code;
}

/** « au Sénégal », « en Côte d'Ivoire », « à Madagascar »: the market inside a French sentence. */
const IN_MARKET: Record<string, string> = {
  CI: "en Côte d'Ivoire",
  SN: "au Sénégal",
  CM: "au Cameroun",
  BJ: "au Bénin",
  TG: "au Togo",
  BF: "au Burkina Faso",
  ML: "au Mali",
  GN: "en Guinée",
  NE: "au Niger",
  GA: "au Gabon",
  CG: "au Congo",
  CD: "en RD Congo",
  MG: "à Madagascar",
  MA: "au Maroc",
  TN: "en Tunisie",
  DZ: "en Algérie",
  FR: "en France",
  BE: "en Belgique",
  CH: "en Suisse",
  CA: "au Canada",
};

export function inMarket(code: string): string {
  return IN_MARKET[code] ?? `sur le marché ${code}`;
}
