import { z } from "../deps.ts";
import { MAX_SCENES, MAX_VOICEOVER_CHARS, SCRIPT_LENGTHS, type ScriptLength } from "../videos/config.ts";
import { MOTION_MUSICS, MOTION_STYLES } from "../videos/motion-spec.ts";

// Inputs of the video module, apart so that its worker (media-run) carries only what it runs.

const trimmed = (max: number) => z.string().trim().min(1).max(max);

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
