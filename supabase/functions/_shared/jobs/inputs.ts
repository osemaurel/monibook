import { z } from "../deps.ts";
import { VISUAL_FORMAT_IDS, VISUAL_STYLE_IDS } from "../visuals/config.ts";
import { MAX_SCENES, MAX_VOICEOVER_CHARS, SCRIPT_LENGTHS, type ScriptLength } from "../videos/config.ts";
import { MOTION_MUSICS, MOTION_STYLES } from "../videos/motion-spec.ts";

// Input schemas of every job kind, kept apart from the executors so job-create stays small.

export const EngineTestInput = z.object({
  topic: z.string().trim().min(1).max(200),
  simulate_failure: z.enum(["none", "first_attempt", "always"]).default("none"),
});

export const EbookInput = z.strictObject({ ebook_id: z.uuid() });

export const ChapterRewriteInput = z.strictObject({
  ebook_id: z.uuid(),
  chapter_id: z.uuid(),
  instructions: z.string().trim().min(1).max(1000).optional(),
});

const trimmed = (max: number) => z.string().trim().min(1).max(max);

/** Texts of the batch come from the project (pre-filled in the form); the server re-reads the rest. */
export const AdVisualsInput = z.strictObject({
  format: z.enum(VISUAL_FORMAT_IDS),
  style: z.enum(VISUAL_STYLE_IDS),
  headline: trimmed(90),
  promise: trimmed(300).optional(),
  price_fcfa: z.number().int().min(0).max(100_000_000).optional(),
  benefits: z.array(trimmed(160)).max(6).default([]),
  call_to_action: trimmed(80),
  guarantee: trimmed(200).optional(),
  /** Optional style reference uploaded by the owner; the executor checks it is in this project. */
  reference_path: z
    .string()
    .regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/visuals\/references\/[A-Za-z0-9_-]{1,80}\.(webp|jpg|jpeg|png)$/)
    .optional(),
});

/** An ad to analyse: a pasted link, a screenshot uploaded to the project, or an ad of our base. */
export const AdAnalysisInput = z.discriminatedUnion("source", [
  z.strictObject({
    source: z.literal("link"),
    url: z.string().trim().min(6).max(2000),
    note: trimmed(500).optional(),
  }),
  z.strictObject({
    source: z.literal("upload"),
    path: z
      .string()
      .regex(
        /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/competition\/uploads\/[A-Za-z0-9_-]{1,80}\.(webp|jpg|jpeg|png)$/,
      ),
    note: trimmed(500).optional(),
  }),
  z.strictObject({ source: z.literal("stored"), ad_id: z.uuid(), note: trimmed(500).optional() }),
]);

export const CopyInput = z.strictObject({ instructions: trimmed(1000).optional() });
export const CopyFreeInput = z.strictObject({ request: z.string().trim().min(10).max(2000) });

// --- Videos

const uuidFolder = "[0-9a-f-]{36}\\/[0-9a-f-]{36}";
const sourcePath = (extensions: string) =>
  z.string().regex(new RegExp(`^${uuidFolder}\\/videos\\/sources\\/[A-Za-z0-9_-]{1,80}\\.(${extensions})$`));

/** The script as the creator left it before launching: it is what the video says. */
export const VideoScript = z
  .strictObject({
    title: trimmed(120),
    scenes: z.array(z.strictObject({ on_screen: trimmed(90), voiceover: trimmed(500) })).min(2).max(
      MAX_SCENES,
    ),
  })
  .refine((s) => s.scenes.reduce((n, scene) => n + scene.voiceover.length, 0) <= MAX_VOICEOVER_CHARS, {
    message: "voice-over too long",
  });

const VoiceChoiceInput = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("stock"), id: z.string().regex(/^[a-z]{2}-[a-z0-9-]{1,40}$/) }),
  z.strictObject({ kind: z.literal("clone"), id: z.uuid() }),
]);
const VideoFormat = z.enum(["9:16", "16:9"]);

export const VideoScriptInput = z.strictObject({
  length: z.enum(Object.keys(SCRIPT_LENGTHS) as [ScriptLength, ...ScriptLength[]]).default("standard"),
  instructions: trimmed(500).optional(),
});

export const VideoMotionInput = z.strictObject({
  format: VideoFormat,
  style: z.enum(MOTION_STYLES),
  music: z.enum(MOTION_MUSICS),
  /** Null: no voice, the text and the music carry the video. */
  voice: VoiceChoiceInput.nullable(),
  use_visuals: z.boolean().default(true),
  script: VideoScript,
});

export const VideoAvatarInput = z.strictObject({
  format: VideoFormat,
  avatar: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("stock"), id: z.string().regex(/^[a-z0-9-]{1,60}$/) }),
    z.strictObject({ kind: z.literal("photo"), id: z.uuid() }),
  ]),
  voice: VoiceChoiceInput,
  script: VideoScript,
});

export const AvatarCreateInput = z.strictObject({
  name: trimmed(60),
  photo_path: sourcePath("webp|jpg|jpeg|png"),
});

export const VoiceCloneInput = z.strictObject({
  name: trimmed(60),
  sample_path: sourcePath("webm|ogg|mp3|m4a|wav"),
  /** The creator certifies the voice is theirs, or that its owner agreed. */
  consent: z.literal(true),
});

export const JOB_INPUTS: Record<string, z.ZodType> = {
  engine_test: EngineTestInput,
  ebook_titles: EbookInput,
  ebook_summary: EbookInput,
  ebook_outline: EbookInput,
  ebook_write_short: EbookInput,
  ebook_write_standard: EbookInput,
  ebook_write_complete: EbookInput,
  ebook_cover: EbookInput,
  ebook_chapter_rewrite: ChapterRewriteInput,
  ad_visuals: AdVisualsInput,
  copy_hooks: CopyInput,
  copy_facebook_short: CopyInput,
  copy_facebook_long: CopyInput,
  copy_sales_page: CopyInput,
  copy_email_sequence: CopyInput,
  copy_product_description: CopyInput,
  copy_social_captions: CopyInput,
  copy_free: CopyFreeInput,
  ad_analysis: AdAnalysisInput,
  video_script: VideoScriptInput,
  video_motion: VideoMotionInput,
  video_avatar: VideoAvatarInput,
  avatar_create: AvatarCreateInput,
  voice_clone: VoiceCloneInput,
};
