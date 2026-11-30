// What the job runner sends to the motion renderer (render/spec.ts at the root of the repository is
// the renderer's side of the same contract; a test checks both agree).

export const MOTION_FORMATS = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
} as const;
export type MotionFormat = keyof typeof MOTION_FORMATS;

export const MOTION_STYLES = ["impact", "elegant", "fresh"] as const;
export type MotionStyle = (typeof MOTION_STYLES)[number];

export const MOTION_MUSICS = ["calm", "upbeat", "inspiring", "none"] as const;
export type MotionMusic = (typeof MOTION_MUSICS)[number];

/** Longest video, all scenes together. */
export const MAX_VIDEO_MS = 90_000;
export const MAX_SCENE_MS = 45_000;
/** A scene's voice starts this long after the scene. */
export const VOICE_LEAD_MS = 250;

export interface MotionScene {
  kind: "hook" | "point" | "cta";
  text: string;
  image: string | null;
  durationMs: number;
  voice: { url: string; durationMs: number } | null;
}

export interface MotionSpec {
  version: 1;
  format: MotionFormat;
  style: MotionStyle;
  music: MotionMusic;
  scenes: MotionScene[];
  offer: {
    title: string;
    price: string | null;
    cta: string | null;
    guarantee: string | null;
    cover: string | null;
  };
  output: { video: string; poster: string; status: string };
}

/** Written by the renderer at `output.status` once it is over. */
export type MotionRenderStatus =
  | { status: "done"; durationMs: number; bytes: number; width: number; height: number }
  | { status: "failed"; reason: string };
