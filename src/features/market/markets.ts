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
