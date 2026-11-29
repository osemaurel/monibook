export const ANALYSIS_JOB_KIND = "ad_analysis";
export const NOTE_MAX_LENGTH = 500;

/**
 * The library reference behind a pasted link (an ad library link with « id= ») or a bare reference.
 * The server checks it again; this only spares a launch that could not succeed.
 */
export function adRefFromInput(input: string): string | null {
  const text = input.trim();
  if (/^\d{6,25}$/.test(text)) return text;
  try {
    const url = new URL(text);
    const id = url.searchParams.get("id");
    if (/(^|\.)facebook\.com$/.test(url.hostname) && url.pathname.includes("/ads/library") && id && /^\d{6,25}$/.test(id)) {
      return id;
    }
  } catch {
    // Not a link.
  }
  return null;
}

/** What an analysis report covers, in the order it is read. */
export const REPORT_TEXT_SECTIONS = [
  { key: "product", label: "Produit" },
  { key: "audience", label: "Audience" },
  { key: "angle", label: "Angle" },
  { key: "promise_structure", label: "Structure de la promesse" },
  { key: "trigger", label: "Déclencheur" },
] as const;

export const REPORT_LIST_SECTIONS = [
  { key: "strengths", label: "Forces" },
  { key: "weaknesses", label: "Faiblesses" },
] as const;
