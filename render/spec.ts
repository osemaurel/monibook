import { z } from "zod";

// What the job runner sends to the motion renderer. The server computes every duration (from the
// synthesized voice) and signs every link; the renderer only draws, mixes and uploads.

export const FORMATS = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
} as const;
export type Format = keyof typeof FORMATS;

export const STYLES = ["impact", "elegant", "fresh"] as const;
export type Style = (typeof STYLES)[number];

export const MUSICS = ["calm", "upbeat", "inspiring", "none"] as const;
export type Music = (typeof MUSICS)[number];

export const MAX_TOTAL_MS = 90_000;

/** A scene's voice starts this long after the scene, once its text has begun to appear. */
export const VOICE_LEAD_MS = 250;

const url = z.url().max(4000);

export const Scene = z.object({
  kind: z.enum(["hook", "point", "cta"]),
  text: z.string().trim().min(1).max(90),
  image: url.nullable(),
  durationMs: z.number().int().min(1500).max(30_000),
  voice: z.object({ url, durationMs: z.number().int().min(0).max(30_000) }).nullable(),
});
export type Scene = z.infer<typeof Scene>;

export const RenderSpec = z
  .object({
    version: z.literal(1),
    format: z.enum(["9:16", "16:9"]),
    style: z.enum(STYLES),
    music: z.enum(MUSICS),
    scenes: z.array(Scene).min(2).max(10),
    offer: z.object({
      title: z.string().trim().min(1).max(120),
      price: z.string().trim().max(40).nullable(),
      cta: z.string().trim().max(80).nullable(),
      guarantee: z.string().trim().max(200).nullable(),
      cover: url.nullable(),
    }),
    output: z.object({ video: url, poster: url, status: url }),
  })
  .refine((spec) => spec.scenes.reduce((sum, s) => sum + s.durationMs, 0) <= MAX_TOTAL_MS, {
    message: "video too long",
  });
export type RenderSpec = z.infer<typeof RenderSpec>;

/** What the renderer writes at the status link once it is over. */
export type RenderStatus =
  | { status: "done"; durationMs: number; bytes: number; width: number; height: number }
  | { status: "failed"; reason: string };

/** Every link must point to our own storage: the renderer never fetches anything else. */
export function linksStayOn(spec: RenderSpec, allowedOrigin: string): boolean {
  const links = [
    ...spec.scenes.flatMap((s) => [s.image, s.voice?.url ?? null]),
    spec.offer.cover,
    spec.output.video,
    spec.output.poster,
    spec.output.status,
  ].filter((link): link is string => link !== null);
  return links.every((link) => {
    try {
      return new URL(link).origin === allowedOrigin;
    } catch {
      return false;
    }
  });
}
