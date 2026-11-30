import { createCanvas } from "@napi-rs/canvas";
import ffmpegStatic from "ffmpeg-static";
import { spawn } from "node:child_process";
import { stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { composeMusic, encodeWav, SAMPLE_RATE } from "./music.js";
import { createPainter, type Inputs, posterTime, timeline } from "./scenes.js";
import { FORMATS, type RenderSpec, VOICE_LEAD_MS } from "./spec.js";
import { loadFonts } from "./style.js";

export const FPS = 25;
/** Leaves room under the storage limit, whatever the length. */
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;
const AUDIO_BITRATE = 128_000;

export interface RenderInputs extends Inputs {
  /** One file per scene, null when the scene is silent. */
  voices: (string | null)[];
}

export interface RenderResult {
  videoPath: string;
  poster: Buffer;
  durationMs: number;
  width: number;
  height: number;
  bytes: number;
}

export class RenderFailure extends Error {
  constructor(readonly reason: string, detail?: string) {
    super(detail ? `${reason}: ${detail}` : reason);
  }
}

function ffmpegBinary(): string {
  const path = process.env.FFMPEG_PATH ?? ffmpegStatic;
  if (!path) throw new RenderFailure("encoder_missing");
  return path;
}

/** Music under the voices, louder when nobody speaks. */
export function audioGraph(spec: RenderSpec, voiceInputs: { input: number; delayMs: number }[]): string {
  const speaks = voiceInputs.length > 0;
  const parts = [
    `[0:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]`,
    spec.music === "none" ? `[1:a]anull[bg]` : `[1:a]volume=${speaks ? 0.2 : 0.8}[bg]`,
    ...voiceInputs.map(({ input, delayMs }, k) =>
      `[${input}:a]aformat=sample_rates=${SAMPLE_RATE}:channel_layouts=stereo,adelay=${delayMs}:all=1[v${k}]`
    ),
  ];
  const mixed = speaks
    ? `[bg]${voiceInputs.map((_, k) => `[v${k}]`).join("")}amix=inputs=${voiceInputs.length + 1}:duration=first:normalize=0,`
    : `[bg]`;
  parts.push(`${mixed}alimiter=limit=0.95[a]`);
  return parts.join(";");
}

export async function renderVideo(
  spec: RenderSpec,
  inputs: RenderInputs,
  workDir: string,
  options: { deadline?: number } = {},
): Promise<RenderResult> {
  loadFonts();
  const { width, height } = FORMATS[spec.format];
  const { starts, total } = timeline(spec);
  const frames = Math.round(total * FPS);
  const videoPath = join(workDir, "video.mp4");

  // Background track: composed music, or silence so every video has an audio track.
  const args = ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-r", String(FPS), "-i", "pipe:0"];
  if (spec.music === "none") {
    args.push("-f", "lavfi", "-t", total.toFixed(3), "-i", `anullsrc=r=${SAMPLE_RATE}:cl=stereo`);
  } else {
    const musicPath = join(workDir, "music.wav");
    await writeFile(musicPath, encodeWav(composeMusic(spec.music, total + 0.5, frames)));
    args.push("-i", musicPath);
  }
  const voiceInputs: { input: number; delayMs: number }[] = [];
  inputs.voices.forEach((path, i) => {
    if (!path) return;
    args.push("-i", path);
    voiceInputs.push({ input: 2 + voiceInputs.length, delayMs: Math.round(starts[i] * 1000) + VOICE_LEAD_MS });
  });

  const videoBitrate = Math.max(1_500_000, Math.min(6_000_000, (MAX_VIDEO_BYTES * 8) / total - AUDIO_BITRATE));
  args.push(
    "-filter_complex",
    audioGraph(spec, voiceInputs),
    "-map",
    "[v]",
    "-map",
    "[a]",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-maxrate",
    String(Math.round(videoBitrate)),
    "-bufsize",
    String(Math.round(videoBitrate * 2)),
    "-profile:v",
    "high",
    "-g",
    String(FPS * 2),
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-color_range",
    "tv",
    "-c:a",
    "aac",
    "-b:a",
    String(AUDIO_BITRATE),
    "-ar",
    String(SAMPLE_RATE),
    "-t",
    total.toFixed(3),
    "-movflags",
    "+faststart",
    videoPath,
  );

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const paint = createPainter(ctx, spec, inputs);

  const encoder = spawn(ffmpegBinary(), args, { stdio: ["pipe", "ignore", "pipe"] });
  let errors = "";
  encoder.stderr.on("data", (chunk: Buffer) => {
    errors = (errors + chunk.toString()).slice(-2000);
  });
  const finished = new Promise<void>((resolve, reject) => {
    encoder.on("error", (error) => reject(new RenderFailure("encoder_failed", error.message)));
    encoder.on("close", (code) => code === 0 ? resolve() : reject(new RenderFailure("encoder_failed", errors.trim())));
  });
  // Without this, an encoder that dies mid-way would crash the process with EPIPE.
  encoder.stdin.on("error", () => {});
  finished.catch(() => {});

  try {
    for (let f = 0; f < frames; f++) {
      if (options.deadline && Date.now() > options.deadline) throw new RenderFailure("too_slow");
      if (encoder.exitCode !== null) break;
      paint(f / FPS);
      if (!encoder.stdin.write(canvas.data())) {
        await new Promise<void>((resolve) => {
          const done = () => {
            encoder.stdin.off("drain", done);
            encoder.off("close", done);
            resolve();
          };
          encoder.stdin.once("drain", done);
          encoder.once("close", done);
        });
      }
    }
  } catch (error) {
    encoder.kill("SIGKILL");
    throw error;
  }
  encoder.stdin.end();
  await finished;

  // Poster at half size: it is shown before the video loads, on slow connections too.
  paint(posterTime(spec));
  const poster = createCanvas(width / 2, height / 2);
  const posterCtx = poster.getContext("2d");
  posterCtx.imageSmoothingQuality = "high";
  posterCtx.drawImage(canvas, 0, 0, width / 2, height / 2);

  const bytes = (await stat(videoPath)).size;
  return {
    videoPath,
    poster: await poster.encode("jpeg", 78),
    durationMs: Math.round(total * 1000),
    width,
    height,
    bytes,
  };
}
