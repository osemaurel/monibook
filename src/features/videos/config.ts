// Same ids and limits as the server (supabase/functions/_shared/videos and jobs/inputs.ts).

export const SCRIPT_JOB_KIND = "video_script";
export const MOTION_JOB_KIND = "video_motion";
export const AVATAR_JOB_KIND = "video_avatar";
export const AVATAR_CREATE_JOB_KIND = "avatar_create";
export const VOICE_CLONE_JOB_KIND = "voice_clone";
export const VIDEO_JOB_KINDS = [MOTION_JOB_KIND, AVATAR_JOB_KIND];

export const MIN_SCENES = 2;
export const MAX_SCENES = 10;
export const ON_SCREEN_MAX = 90;
export const VOICEOVER_MAX = 500;
export const TITLE_MAX = 120;
export const TOTAL_VOICEOVER_MAX = 1200;
/** Speaking pace used to give an idea of the length. */
export const CHARACTERS_PER_SECOND = 15;

export const SCRIPT_LENGTHS = {
  short: { label: "Courte", scenes: 4, description: "4 scènes, environ 30 secondes" },
  standard: { label: "Standard", scenes: 6, description: "6 scènes, environ 1 minute" },
} as const;
export type ScriptLength = keyof typeof SCRIPT_LENGTHS;

export const VIDEO_FORMATS = {
  "9:16": { label: "Verticale", use: "Reels, TikTok, statuts WhatsApp", aspect: "aspect-[9/16]" },
  "16:9": { label: "Horizontale", use: "YouTube, Facebook, site web", aspect: "aspect-video" },
} as const;
export type VideoFormat = keyof typeof VIDEO_FORMATS;

export const MOTION_STYLES = {
  impact: { label: "Impact", description: "Sombre, orange vif, très lisible", swatch: ["#111827", "#f97316", "#ffffff"] },
  elegant: { label: "Élégant", description: "Bleu nuit, doré, titres à empattements", swatch: ["#0b1324", "#d4af37", "#f8f5ec"] },
  fresh: { label: "Frais", description: "Clair, turquoise, aéré", swatch: ["#f0fdfa", "#0d9488", "#0f172a"] },
} as const;
export type MotionStyle = keyof typeof MOTION_STYLES;

export const MUSICS = {
  upbeat: "Entraînante",
  inspiring: "Inspirante",
  calm: "Calme",
  none: "Sans musique",
} as const;
export type Music = keyof typeof MUSICS;

export interface ScriptScene {
  on_screen: string;
  voiceover: string;
}

export function sceneLabel(index: number, count: number): string {
  if (index === 0) return "Accroche";
  if (index === count - 1) return "Appel à l'action";
  return `Point ${index}`;
}

export function voiceoverLength(scenes: ScriptScene[]): number {
  return scenes.reduce((total, s) => total + s.voiceover.trim().length, 0);
}

/** Rough length of the spoken script, in seconds. */
export function spokenSeconds(scenes: ScriptScene[]): number {
  return Math.round(voiceoverLength(scenes) / CHARACTERS_PER_SECOND);
}

/** Same rules as the database: what the server would refuse is reported before saving. */
export function scriptError(title: string, scenes: ScriptScene[]): string | null {
  const name = title.trim();
  if (name.length === 0) return "Donnez un titre à la vidéo.";
  if (name.length > TITLE_MAX) return `Le titre dépasse ${TITLE_MAX} caractères.`;
  if (scenes.length < MIN_SCENES || scenes.length > MAX_SCENES) {
    return `Le script compte entre ${MIN_SCENES} et ${MAX_SCENES} scènes.`;
  }
  for (const [i, scene] of scenes.entries()) {
    const label = sceneLabel(i, scenes.length);
    if (!scene.on_screen.trim()) return `${label} : indiquez le texte affiché.`;
    if (scene.on_screen.trim().length > ON_SCREEN_MAX) return `${label} : le texte affiché dépasse ${ON_SCREEN_MAX} caractères.`;
    if (!scene.voiceover.trim()) return `${label} : indiquez ce que dit la voix.`;
    if (scene.voiceover.trim().length > VOICEOVER_MAX) return `${label} : la voix dépasse ${VOICEOVER_MAX} caractères.`;
  }
  if (voiceoverLength(scenes) > TOTAL_VOICEOVER_MAX) {
    return `La voix compte plus de ${TOTAL_VOICEOVER_MAX} caractères au total : raccourcissez-la pour rester sous 90 secondes.`;
  }
  return null;
}

/** "1 min 05" or "42 s". */
export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")}`;
}
