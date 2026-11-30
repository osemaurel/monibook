import { loadOwnedProject } from "../../../projects/context.ts";
import { JobError } from "../../errors.ts";
import { AvatarCreateInput, VoiceCloneInput } from "../../inputs-videos.ts";
import { defineJobKind } from "../../types.ts";
import { assertOwnSource } from "./shared.ts";

const PHOTO_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const AUDIO_TYPES: Record<string, string> = {
  webm: "audio/webm",
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
};

const typeOf = (path: string, types: Record<string, string>) => types[path.split(".").pop()!.toLowerCase()];

/** A presenter made from the creator's photo, reusable in all their projects. */
export const avatarCreate = defineJobKind({
  input: AvatarCreateInput,
  async run(input, ctx) {
    await loadOwnedProject(ctx);
    assertOwnSource(ctx, input.photo_path);
    const saved = await ctx.data.videos.savedByJob("video_avatars", ctx.jobId);
    if (saved) return { output: { avatar_id: saved, name: input.name } };

    await ctx.progress(10, "Lecture de la photo");
    const file = await ctx.data.files.download(input.photo_path);
    if (!file) throw new JobError("source_not_found", false);
    await ctx.progress(30, "Création de l'avatar");
    const { ref } = await ctx.services.video.createPhotoAvatar({
      name: input.name,
      photo: { data: file.data, mimeType: typeOf(input.photo_path, PHOTO_TYPES) },
    });
    await ctx.progress(90, "Enregistrement de l'avatar");
    const avatarId = await ctx.data.videos.saveAvatar({
      userId: ctx.userId,
      jobId: ctx.jobId,
      name: input.name,
      photoPath: input.photo_path,
      ref,
    });
    return {
      output: { avatar_id: avatarId, name: input.name, simulated: ctx.services.video.avatarSimulated },
    };
  },
});

/** A voice cloned from a sample the creator recorded or sent, with their consent. */
export const voiceClone = defineJobKind({
  input: VoiceCloneInput,
  async run(input, ctx) {
    const project = await loadOwnedProject(ctx);
    assertOwnSource(ctx, input.sample_path);
    const saved = await ctx.data.videos.savedByJob("voice_clones", ctx.jobId);
    if (saved) return { output: { voice_id: saved, name: input.name } };

    await ctx.progress(10, "Lecture de l'échantillon");
    const file = await ctx.data.files.download(input.sample_path);
    if (!file) throw new JobError("source_not_found", false);
    await ctx.progress(30, "Clonage de la voix");
    const { ref } = await ctx.services.voice.clone({
      name: input.name,
      sample: { data: file.data, mimeType: typeOf(input.sample_path, AUDIO_TYPES) },
      language: project.language,
    });
    await ctx.progress(90, "Enregistrement de la voix");
    const voiceId = await ctx.data.videos.saveVoiceClone({
      userId: ctx.userId,
      jobId: ctx.jobId,
      name: input.name,
      samplePath: input.sample_path,
      ref,
    });
    return { output: { voice_id: voiceId, name: input.name, simulated: ctx.services.voice.simulated } };
  },
});
