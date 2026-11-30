import { z } from "../../../deps.ts";
import { formatFcfa } from "../../../format.ts";
import { loadOwnedProject, productTitle } from "../../../projects/context.ts";
import type { ProjectContext } from "../../../projects/types.ts";
import {
  sceneDurations,
  sceneKind,
  sumOf,
  VIDEO_FORMAT_LABELS,
  videoFolder,
} from "../../../videos/config.ts";
import { MAX_VIDEO_MS, type MotionFormat, type MotionSpec } from "../../../videos/motion-spec.ts";
import type { ProjectImage } from "../../../videos/types.ts";
import { JobError } from "../../errors.ts";
import { VideoMotionInput } from "../../inputs-videos.ts";
import { defineJobKind, type JobContext, type JobResult, type PendingAsset } from "../../types.ts";
import { audioExtension, resolveVoice } from "./shared.ts";

/** Links handed to the renderer: it starts at once, so an hour is plenty. */
const INPUT_LINK_SECONDS = 3600;
/** Back to check the render every so often. */
const POLL_SECONDS = 10;
/** Past this, the render is considered lost and the attempt fails (the next one starts over). */
const RENDER_TIMEOUT_MS = 10 * 60_000;
/** Voices synthesized per invocation before handing over, to stay within the platform limits. */
const VOICE_BUDGET_MS = 60_000;

/** Failures the renderer reports that another attempt will not fix. */
const FINAL_RENDER_FAILURES = new Set(["input_invalid", "input_too_large", "encoder_missing"]);

const Voices = z.array(z.object({ path: z.string(), duration_ms: z.number().int() }).nullable());
const MotionState = z.object({
  voices: Voices.optional(),
  render: z
    .object({
      attempt: z.number().int(),
      submitted_at: z.number(),
      status_path: z.string(),
      expected_ms: z.number(),
    })
    .nullable()
    .optional(),
});

const RenderStatus = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("done"),
    durationMs: z.number().int().positive(),
    bytes: z.number().int().positive(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  z.object({ status: z.literal("failed"), reason: z.string().max(100) }),
]);

type Input = z.output<typeof VideoMotionInput>;

/** Ad visuals of the right orientation first, then the others; at most four. */
export function pickImages(images: ProjectImage[], format: MotionFormat): ProjectImage[] {
  const preferred = format === "9:16" ? "vertical" : "square";
  return [...images.filter((i) => i.format === preferred), ...images.filter((i) => i.format !== preferred)]
    .slice(0, 4);
}

/** The hook and every other point get a picture; the last scene shows the product. */
export function imageForScene(index: number, count: number, images: string[], cover: string | null) {
  const kind = sceneKind(index, count);
  if (kind === "cta") return cover ? null : images[0] ?? null;
  if (kind === "hook") return images[0] ?? null;
  return index % 2 === 0 ? images[index / 2] ?? null : null;
}

function offerOf(project: ProjectContext) {
  const cut = (value: string | null, max: number) => value?.trim().slice(0, max).trim() || null;
  return {
    title: productTitle(project).slice(0, 120),
    price: project.priceFcfa !== null ? formatFcfa(project.priceFcfa) : null,
    cta: cut(project.callToAction, 80),
    guarantee: cut(project.guarantee, 200),
  };
}

/** Synthesizes the missing voices, one scene at a time, recording each one as soon as it is stored. */
async function synthesizeVoices(
  input: Input,
  ctx: JobContext,
  project: ProjectContext,
  folder: string,
  done: z.infer<typeof Voices>,
) {
  const scenes = input.script.scenes;
  const voices = scenes.map((_, i) => done[i] ?? null);
  const voice = await resolveVoice(ctx, input.voice!);
  const language = project.language;
  for (let i = 0; i < scenes.length; i++) {
    if (voices[i]) continue;
    if (voices.some((v) => v !== null) && ctx.elapsedMs() > VOICE_BUDGET_MS) return null;
    await ctx.progress(
      5 + 20 * i / scenes.length,
      `Enregistrement de la voix, scène ${i + 1} sur ${scenes.length}`,
    );
    const speech = await ctx.services.voice.synthesize({ text: scenes[i].voiceover, voice, language });
    const path = `${folder}/voice-${i + 1}.${audioExtension(speech.audio.mimeType)}`;
    await ctx.data.files.upload(path, speech.audio);
    voices[i] = { path, duration_ms: speech.durationMs };
    await ctx.updateAsset({ voices });
  }
  return voices as { path: string; duration_ms: number }[];
}

async function buildSpec(
  input: Input,
  ctx: JobContext,
  project: ProjectContext,
  folder: string,
  durations: number[],
  voices: { path: string; duration_ms: number }[] | null,
  statusPath: string,
): Promise<MotionSpec> {
  const files = ctx.data.files;
  const sign = (path: string) => files.signedUrl(path, INPUT_LINK_SECONDS);
  const coverPath = project.product?.coverPath ?? project.coverPath;
  const cover = coverPath ? await sign(coverPath) : null;
  const pictures = input.use_visuals
    ? pickImages(await ctx.data.videos.projectImages(ctx.projectId, ctx.userId), input.format)
    : [];
  const images = await Promise.all(pictures.map((p) => sign(p.path)));
  const count = input.script.scenes.length;

  const scenes = await Promise.all(input.script.scenes.map(async (scene, i) => ({
    kind: sceneKind(i, count),
    text: scene.on_screen,
    image: imageForScene(i, count, images, cover),
    durationMs: durations[i],
    voice: voices ? { url: await sign(voices[i].path), durationMs: voices[i].duration_ms } : null,
  })));

  return {
    version: 1,
    format: input.format,
    style: input.style,
    music: input.music,
    scenes,
    offer: { ...offerOf(project), cover },
    output: {
      video: await files.signedUploadUrl(`${folder}/video.mp4`),
      poster: await files.signedUploadUrl(`${folder}/poster.jpg`),
      status: await files.signedUploadUrl(statusPath),
    },
  };
}

function finished(
  input: Input,
  asset: PendingAsset,
  folder: string,
  file: { bytes: number; durationMs: number; width: number; height: number; poster: boolean },
  simulated: { video: boolean; voice: boolean },
): JobResult {
  return {
    output: {
      format: input.format,
      style: input.style,
      music: input.music,
      voice: input.voice !== null,
      scenes: input.script.scenes.length,
      duration_ms: file.durationMs,
    },
    assets: [{
      id: asset.id,
      kind: "video",
      storage_path: `${folder}/video.mp4`,
      mime_type: "video/mp4",
      size_bytes: file.bytes,
      content: {
        poster_path: file.poster ? `${folder}/poster.jpg` : null,
        duration_ms: file.durationMs,
        width: file.width,
        height: file.height,
        simulated_video: simulated.video,
        simulated_voice: simulated.voice,
      },
    }],
  };
}

/** Checks the status file the renderer writes once it is over. */
async function awaitRender(
  input: Input,
  ctx: JobContext,
  asset: PendingAsset,
  folder: string,
  render: { submitted_at: number; status_path: string; expected_ms: number },
): Promise<JobResult> {
  const file = await ctx.data.files.download(render.status_path);
  const waited = ctx.now() - render.submitted_at;
  if (!file) {
    if (waited > RENDER_TIMEOUT_MS) throw new JobError("generation_failed", true, "render timed out");
    await ctx.progress(30 + 65 * Math.min(0.97, waited / render.expected_ms), "Rendu de la vidéo");
    return { continueLater: true, retryAfterSeconds: POLL_SECONDS };
  }
  let status: z.infer<typeof RenderStatus>;
  try {
    status = RenderStatus.parse(JSON.parse(new TextDecoder().decode(file.data)));
  } catch {
    throw new JobError("generation_failed", true, "unreadable render status");
  }
  if (status.status === "failed") {
    throw new JobError(
      "generation_failed",
      !FINAL_RENDER_FAILURES.has(status.reason),
      `render failed: ${status.reason}`,
    );
  }
  await ctx.progress(98, "Enregistrement de la vidéo");
  return finished(input, asset, folder, { ...status, poster: true }, {
    video: false,
    voice: input.voice !== null && ctx.services.voice.simulated,
  });
}

/**
 * Standard video: our animated templates with the script's texts, the project's pictures, music and
 * optionally a synthesized voice. The asset row exists from the start; the render runs elsewhere and
 * this job comes back to check on it, whether or not the creator is still there.
 */
export const videoMotion = defineJobKind({
  input: VideoMotionInput,
  async run(input, ctx) {
    const project = await loadOwnedProject(ctx);
    const folder = videoFolder(ctx);
    const asset = await ctx.beginAsset({
      kind: "video",
      title: `Vidéo ${VIDEO_FORMAT_LABELS[input.format]} · ${input.script.title}`.slice(0, 160),
      storage_path: `${folder}/video.mp4`,
      content: { type: "motion_video", format: input.format, style: input.style, music: input.music },
    });
    const state = MotionState.parse(asset.content);

    // A render of this attempt is under way: only check on it.
    if (state.render && state.render.attempt === ctx.attempt) {
      return await awaitRender(input, ctx, asset, folder, state.render);
    }

    await ctx.progress(5, "Préparation de la vidéo");
    let voices: { path: string; duration_ms: number }[] | null = null;
    if (input.voice) {
      voices = await synthesizeVoices(input, ctx, project, folder, state.voices ?? []);
      if (!voices) return { continueLater: true };
    }

    const durations = sceneDurations(input.script.scenes, voices?.map((v) => v.duration_ms) ?? null);
    if (!durations || sumOf(durations) > MAX_VIDEO_MS) throw new JobError("video_too_long", false);

    await ctx.progress(28, "Envoi au rendu");
    const statusPath = `${folder}/render-${ctx.attempt}.json`;
    const spec = await buildSpec(input, ctx, project, folder, durations, voices, statusPath);
    const submission = await ctx.services.video.motion.render(spec);

    if (submission.state === "done") {
      await ctx.progress(95, "Enregistrement de la vidéo");
      if (submission.poster) await ctx.data.files.upload(`${folder}/poster.jpg`, submission.poster);
      const bytes = await ctx.data.files.upload(`${folder}/video.mp4`, submission.video);
      return finished(input, asset, folder, { ...submission, bytes, poster: !!submission.poster }, {
        video: submission.simulated,
        voice: input.voice !== null && ctx.services.voice.simulated,
      });
    }

    const total = sumOf(durations);
    await ctx.updateAsset({
      render: {
        attempt: ctx.attempt,
        submitted_at: ctx.now(),
        status_path: statusPath,
        expected_ms: total * 1.6 + 20_000,
      },
    });
    await ctx.progress(30, "Rendu de la vidéo");
    return { continueLater: true, retryAfterSeconds: POLL_SECONDS };
  },
});
