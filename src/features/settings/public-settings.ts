import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

// Public settings (modules, offers, legal identity), readable by visitors too. Parsed by hand, without
// zod: the module switches are read by the first screen.

export const MODULE_KEYS = ["ebook", "visuals", "videos", "copy", "competition", "niches"] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];
export type ModuleSwitches = Record<ModuleKey, boolean>;

export const MODULE_LABELS: Record<ModuleKey, string> = {
  ebook: "Ebook",
  visuals: "Visuels publicitaires",
  videos: "Vidéos",
  copy: "Textes de vente",
  competition: "Analyse de la concurrence",
  niches: "Niches",
};

export interface Pack {
  id: string;
  label: string;
  credits: number;
  price_fcfa: number;
}

export interface Offers {
  currency: "XOF" | "XAF";
  access: { price_fcfa: number; credits: number };
  packs: Pack[];
}

export const LEGAL_FIELDS = [
  { key: "company", label: "Raison sociale" },
  { key: "legal_form", label: "Forme juridique et capital" },
  { key: "address", label: "Adresse du siège" },
  { key: "registration", label: "Immatriculation (RCCM)" },
  { key: "tax_id", label: "Numéro d'identification fiscale" },
  { key: "director", label: "Directeur de la publication" },
  { key: "email", label: "E-mail de contact" },
  { key: "phone", label: "Téléphone" },
  { key: "host", label: "Hébergeur du site" },
] as const;
export type LegalKey = (typeof LEGAL_FIELDS)[number]["key"];
export type Legal = Partial<Record<LegalKey, string>>;

export const settingsKeys = {
  modules: ["settings", "modules"] as const,
  offers: ["settings", "offers"] as const,
  legal: ["settings", "legal"] as const,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown, min: number): value is number {
  return Number.isInteger(value) && (value as number) >= min;
}

/** A module is on unless it was explicitly switched off. */
export function parseModules(value: unknown): ModuleSwitches {
  const source = isRecord(value) ? value : {};
  return Object.fromEntries(MODULE_KEYS.map((key) => [key, source[key] !== false])) as ModuleSwitches;
}

/** Null until the offers are completely set: nothing is sold on a partial price list. */
export function parseOffers(value: unknown): Offers | null {
  if (!isRecord(value) || !isRecord(value.access) || !Array.isArray(value.packs)) return null;
  if (value.currency !== "XOF" && value.currency !== "XAF") return null;
  const { price_fcfa, credits } = value.access;
  if (!isCount(price_fcfa, 1) || !isCount(credits, 0)) return null;
  const packs = value.packs.flatMap((pack): Pack[] =>
    isRecord(pack) && typeof pack.id === "string" && typeof pack.label === "string" &&
      isCount(pack.credits, 1) && isCount(pack.price_fcfa, 1)
      ? [{ id: pack.id, label: pack.label, credits: pack.credits, price_fcfa: pack.price_fcfa }]
      : []
  );
  return { currency: value.currency, access: { price_fcfa, credits }, packs };
}

export function parseLegal(value: unknown): Legal {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    LEGAL_FIELDS.flatMap(({ key }) => {
      const text = value[key];
      return typeof text === "string" && text.trim() ? [[key, text.trim()]] : [];
    }),
  );
}

async function readSetting(key: string): Promise<unknown> {
  const { data, error } = await supabase.from("settings").select("value").eq("key", key).maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
}

export function useModules() {
  return useQuery({
    queryKey: settingsKeys.modules,
    staleTime: 5 * 60_000,
    queryFn: async () => parseModules(await readSetting("modules")),
  });
}

/** Switches as known now: everything on while loading or unreadable (the server refuses anyway). */
export function useModuleSwitches(): ModuleSwitches {
  return useModules().data ?? parseModules(null);
}

export function useOffers() {
  return useQuery({
    queryKey: settingsKeys.offers,
    staleTime: 5 * 60_000,
    queryFn: async () => parseOffers(await readSetting("offers")),
  });
}

export function useLegal() {
  return useQuery({
    queryKey: settingsKeys.legal,
    staleTime: 10 * 60_000,
    queryFn: async () => parseLegal(await readSetting("legal")),
  });
}

/** The module a job kind belongs to (same mapping as the server's private.job_module). */
export function moduleOfKind(kind: string): ModuleKey | null {
  if (kind.startsWith("ebook_")) return "ebook";
  if (kind === "ad_visuals") return "visuals";
  if (kind.startsWith("copy_")) return "copy";
  if (kind === "ad_analysis") return "competition";
  if (["video_script", "video_motion", "video_avatar", "avatar_create", "voice_clone"].includes(kind)) return "videos";
  return null;
}
