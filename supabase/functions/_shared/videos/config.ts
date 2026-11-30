import { MAX_SCENE_MS, type MotionFormat, VOICE_LEAD_MS } from "./motion-spec.ts";
import type { ScriptScene } from "./types.ts";

// Shared by the script, motion and avatar generations. The client keeps the same ids and labels.

export const VIDEO_FORMAT_LABELS: Record<MotionFormat, string> = {
  "9:16": "verticale",
  "16:9": "horizontale",
};

export const SCRIPT_LENGTHS = {
  short: { scenes: 4, maxVoiceChars: 480 },
  standard: { scenes: 6, maxVoiceChars: 900 },
} as const;
export type ScriptLength = keyof typeof SCRIPT_LENGTHS;

/** All the voice-overs of a script together: about 80 seconds of speech. */
export const MAX_VOICEOVER_CHARS = 1200;
export const MAX_SCENES = 10;

export function sceneKind(index: number, count: number): "hook" | "point" | "cta" {
  if (index === 0) return "hook";
  return index === count - 1 ? "cta" : "point";
}

const MIN_SCENE_MS = { hook: 3000, point: 3000, cta: 5000 } as const;
/** Time to read the on-screen text without a voice. */
const READ_BASE_MS = 1400;
const READ_PER_CHARACTER_MS = 50;
/** Silence after the voice before the next scene. */
const VOICE_TAIL_MS = 700;
const FRAME_MS = 40;

/**
 * How long each scene lasts: long enough to read its text, and to hear its voice when there is one.
 * Null when a voice alone is longer than a scene may be.
 */
export function sceneDurations(scenes: ScriptScene[], voiceMs: (number | null)[] | null): number[] | null {
  const durations = scenes.map((scene, i) => {
    const kind = sceneKind(i, scenes.length);
    const voice = voiceMs?.[i] ?? null;
    const ms = Math.max(
      MIN_SCENE_MS[kind],
      READ_BASE_MS + scene.on_screen.trim().length * READ_PER_CHARACTER_MS,
      voice === null ? 0 : VOICE_LEAD_MS + voice + VOICE_TAIL_MS,
    );
    return Math.ceil(ms / FRAME_MS) * FRAME_MS;
  });
  return durations.some((d) => d > MAX_SCENE_MS) ? null : durations;
}

export const sumOf = (values: number[]) => values.reduce((total, v) => total + v, 0);

export function voiceoverLength(scenes: ScriptScene[]): number {
  return sumOf(scenes.map((s) => s.voiceover.trim().length));
}

/** Folder of everything a video job stores: the video, its poster, the voices, the render status. */
export function videoFolder(job: { userId: string; projectId: string; jobId: string }): string {
  return `${job.userId}/${job.projectId}/videos/${job.jobId}`;
}

export const AUDIO_EXTENSIONS: Record<string, string> = {
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
  "audio/webm": "webm",
};
