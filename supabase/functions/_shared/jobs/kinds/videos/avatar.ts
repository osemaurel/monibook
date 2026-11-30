import { z } from "../../../deps.ts";
import { loadOwnedProject } from "../../../projects/context.ts";
import type { AvatarChoice } from "../../../services/video/index.ts";
import { VIDEO_FORMAT_LABELS, videoFolder } from "../../../videos/config.ts";
import { MAX_VIDEO_MS } from "../../../videos/motion-spec.ts";
import { JobError } from "../../errors.ts";
import { VideoAvatarInput } from "../../inputs-videos.ts";
import { defineJobKind, type JobContext } from "../../types.ts";
import { audioExtension, resolveVoice } from "./shared.ts";

/** The provider fetches the speech when it starts, possibly after a queue. */
const AUDIO_LINK_SECONDS = 6 * 3600;
const POLL_SECONDS = 15;
/** Past this, the video is considered lost; the next attempt submits it again. */
const AVATAR_TIMEOUT_MS = 45 * 60_000;
/** Rough time a presenter video takes, for the progress bar only. */
const EXPECTED_MS = 4 * 60_000;

const AvatarState = z.object({
  audio: z.object({ path: z.string(), duration_ms: z.number().int() }).nullable().optional(),
  task: z.object({ id: z.string(), submitted_at: z.number() }).nullable().optional(),
});

type Input = z.output<typeof VideoAvatarInput>;

async function resolveAvatar(ctx: JobContext, choice: Input["avatar"]): Promise<AvatarChoice> {
  if (choice.kind === "stock") return { kind: "stock", id: choice.id };
  const avatar = await ctx.data.videos.avatar(ctx.userId, choice.id);
  if (!avatar) throw new JobError("media_not_found", false, "avatar not found for this user");
  return { kind: "photo", ref: avatar.ref };
}

/**
 * Premium video: a presenter speaks the script. The asset row is created before the provider is
 * called, and every reference (speech, provider task) is recorded on it: a closed browser or a
 * restarted worker resumes the same video, it is never made — nor paid — twice.
 */
export const videoAvatar = defineJobKind({
  input: VideoAvatarInput,
  async run(input, ctx) {
    const project = await loadOwnedProject(ctx);
    const folder = videoFolder(ctx);
    const asset = await ctx.beginAsset({
      kind: "video",
      title: `Vidéo avatar ${VIDEO_FORMAT_LABELS[input.format]} · ${input.script.title}`.slice(0, 160),
      storage_path: `${folder}/video.mp4`,
      content: { type: "avatar_video", format: input.format },
    });
    const state = AvatarState.parse(asset.content);
    const video = ctx.services.video;

    if (!state.task) {
      // 1. The speech, recorded once.
      let audio = state.audio ?? null;
      if (!audio) {
        await ctx.progress(5, "Enregistrement de la voix");
        const speech = await ctx.services.voice.synthesize({
          text: input.script.scenes.map((s) => s.voiceover).join("\n\n"),
          voice: await resolveVoice(ctx, input.voice),
          language: project.language,
        });
        if (speech.durationMs > MAX_VIDEO_MS) throw new JobError("video_too_long", false);
        const path = `${folder}/voice.${audioExtension(speech.audio.mimeType)}`;
        await ctx.data.files.upload(path, speech.audio);
        audio = { path, duration_ms: speech.durationMs };
        await ctx.updateAsset({ audio });
      }

      // 2. The video, submitted once; its reference is kept on the asset right away.
      await ctx.progress(15, "Envoi au studio");
      const { taskId } = await video.submitAvatarVideo({
        avatar: await resolveAvatar(ctx, input.avatar),
        audioUrl: await ctx.data.files.signedUrl(audio.path, AUDIO_LINK_SECONDS),
        format: input.format,
        idempotencyKey: ctx.jobId,
      });
      await ctx.updateAsset({ task: { id: taskId, submitted_at: ctx.now() } });
      await ctx.progress(20, "Le présentateur enregistre votre vidéo");
      return { continueLater: true, retryAfterSeconds: POLL_SECONDS };
    }

    // 3. Waiting for the provider.
    const status = await video.pollAvatarVideo(state.task.id);
    const waited = ctx.now() - state.task.submitted_at;
    if (status.state === "pending") {
      if (waited > AVATAR_TIMEOUT_MS) {
        await ctx.updateAsset({ task: null });
        throw new JobError("generation_failed", true, "avatar video timed out");
      }
      const share = status.progress ?? waited / EXPECTED_MS;
      await ctx.progress(20 + 75 * Math.min(0.97, share), "Le présentateur enregistre votre vidéo");
      return { continueLater: true, retryAfterSeconds: POLL_SECONDS };
    }
    if (status.state === "failed") {
      // The next attempt submits again.
      await ctx.updateAsset({ task: null });
      throw new JobError(
        status.reason === "content_rejected" ? "content_rejected" : "generation_failed",
        status.retryable,
        `avatar video failed: ${status.reason}`,
      );
    }

    await ctx.progress(97, "Enregistrement de la vidéo");
    const bytes = await ctx.data.files.upload(`${folder}/video.mp4`, status.video);
    if (status.poster) await ctx.data.files.upload(`${folder}/poster.jpg`, status.poster);
    return {
      output: { format: input.format, avatar: input.avatar.kind, scenes: input.script.scenes.length },
      assets: [{
        id: asset.id,
        kind: "video",
        storage_path: `${folder}/video.mp4`,
        mime_type: status.video.mimeType,
        size_bytes: bytes,
        content: {
          poster_path: status.poster ? `${folder}/poster.jpg` : null,
          duration_ms: status.durationMs ?? state.audio?.duration_ms ?? null,
          width: status.width ?? null,
          height: status.height ?? null,
          simulated_video: video.avatarSimulated,
          simulated_voice: ctx.services.voice.simulated,
        },
      }],
    };
  },
});
