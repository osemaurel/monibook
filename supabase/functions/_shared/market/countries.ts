/** Markets Monibook targets, by ISO code. The client keeps the same list. */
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

export function marketName(code: string): string {
  return MARKETS[code] ?? code;
}
