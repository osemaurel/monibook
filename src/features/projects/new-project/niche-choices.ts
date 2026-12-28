// The niches offered in the list when a project is created; « Autre » lets the creator write their own.

export const NICHE_OPTIONS: string[] = [
  "Agriculture et élevage",
  "Argent et finances",
  "Beauté et soins",
  "Couple et relations",
  "Cuisine",
  "Développement personnel",
  "Emploi et carrière",
  "Entrepreneuriat",
  "Foi et spiritualité",
  "Immobilier",
  "Informatique et numérique",
  "Langues et études",
  "Marketing digital",
  "Mode et couture",
  "Parentalité",
  "Perte de poids",
  "Santé et bien-être",
].sort((a, b) => a.localeCompare(b, "fr"));

/** The listed niche the project's niche is, if it is one of them (as written in the list). */
export function listedNiche(niche: string): string | null {
  const text = niche.trim().toLowerCase();
  return NICHE_OPTIONS.find((option) => option.toLowerCase() === text) ?? null;
}
