import { z } from "zod";
import { MARKET_CODES } from "@/features/market/markets";
import type { Niche } from "@/features/niches/api";
import type { NicheFields } from "./api";

export const MAX_KEYWORDS = 5;
const MAX_PRICE_FCFA = 100_000_000;
const digitsOnly = (value: string) => value.replace(/\s/g, ""); // \s covers the non-breaking spaces too

/** One keyword per line or separated by commas; duplicates are dropped whatever their case. */
export function parseKeywords(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/[\n,;]/)
    .map((k) => k.trim().replace(/\s+/g, " "))
    .filter((k) => {
      const key = k.toLowerCase();
      if (!k || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

const optionalText = (max: number) => z.string().trim().max(max, `${max} caractères maximum.`);
const price = z
  .string()
  .trim()
  .refine((v) => /^\d*$/.test(digitsOnly(v)), "Indiquez un montant entier en FCFA, sans décimale.")
  .refine((v) => Number(digitsOnly(v) || 0) <= MAX_PRICE_FCFA, "Ce montant est trop élevé.");

export const NicheFormSchema = z
  .object({
    name: z.string().trim().min(2, "Donnez un nom à la niche.").max(120, "120 caractères maximum."),
    description: optionalText(2000),
    market: z.string().refine((v) => MARKET_CODES.includes(v), "Choisissez le marché visé."),
    language: z.enum(["fr", "en"]),
    keywords: z.string().superRefine((value, ctx) => {
      const keywords = parseKeywords(value);
      if (keywords.length === 0) ctx.addIssue({ code: "custom", message: "Indiquez au moins un mot-clé." });
      else if (keywords.length > MAX_KEYWORDS) {
        ctx.addIssue({ code: "custom", message: `${MAX_KEYWORDS} mots-clés au maximum.` });
      } else if (keywords.some((k) => k.length < 2 || k.length > 80)) {
        ctx.addIssue({ code: "custom", message: "Chaque mot-clé fait entre 2 et 80 caractères." });
      }
    }),
    audience: optionalText(500),
    angle: optionalText(500),
    promise: optionalText(300),
    price_min: price,
    price_max: price,
    published: z.boolean(),
  })
  .superRefine((values, ctx) => {
    const min = digitsOnly(values.price_min);
    const max = digitsOnly(values.price_max);
    if (min && max && Number(min) > Number(max)) {
      ctx.addIssue({ code: "custom", path: ["price_max"], message: "Le prix maximum doit être supérieur au prix minimum." });
    }
  });
export type NicheFormValues = z.infer<typeof NicheFormSchema>;

export function nicheDefaults(niche?: Niche): NicheFormValues {
  return {
    name: niche?.name ?? "",
    description: niche?.description ?? "",
    market: niche?.market ?? "CI",
    language: niche?.language ?? "fr",
    keywords: niche?.keywords.join("\n") ?? "",
    audience: niche?.audience ?? "",
    angle: niche?.angle ?? "",
    promise: niche?.promise ?? "",
    price_min: niche?.priceMin?.toString() ?? "",
    price_max: niche?.priceMax?.toString() ?? "",
    published: niche?.published ?? false,
  };
}

const orNull = (value: string) => value.trim() || null;
const priceOrNull = (value: string) => (digitsOnly(value) ? Number(digitsOnly(value)) : null);

export function toNicheFields(values: NicheFormValues): Required<NicheFields> {
  return {
    name: values.name.trim(),
    description: orNull(values.description),
    market: values.market,
    language: values.language,
    keywords: parseKeywords(values.keywords),
    audience: orNull(values.audience),
    angle: orNull(values.angle),
    promise: orNull(values.promise),
    price_min_fcfa: priceOrNull(values.price_min),
    price_max_fcfa: priceOrNull(values.price_max),
    published: values.published,
  };
}
