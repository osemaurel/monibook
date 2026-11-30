import type { VoiceChoice } from "../../../services/voice/index.ts";
import { AUDIO_EXTENSIONS } from "../../../videos/config.ts";
import { JobError } from "../../errors.ts";
import type { JobContext } from "../../types.ts";

/** A voice of the catalogue, or one of the creator's cloned voices (its reference stays here). */
export async function resolveVoice(
  ctx: JobContext,
  choice: { kind: "stock"; id: string } | { kind: "clone"; id: string },
): Promise<VoiceChoice> {
  if (choice.kind === "stock") return { kind: "stock", id: choice.id };
  const clone = await ctx.data.videos.voiceClone(ctx.userId, choice.id);
  if (!clone) throw new JobError("media_not_found", false, "voice clone not found for this user");
  return { kind: "clone", ref: clone.ref };
}

/** A file sent for this project's videos: never trust a path from the request. */
export function assertOwnSource(ctx: JobContext, path: string) {
  if (!path.startsWith(`${ctx.userId}/${ctx.projectId}/videos/sources/`)) {
    throw new JobError("invalid_input", false, "source outside the project");
  }
}

export function audioExtension(mimeType: string): string {
  const extension = AUDIO_EXTENSIONS[mimeType.split(";")[0].trim()];
  if (!extension) throw new JobError("generation_failed", true, `unexpected audio type ${mimeType}`);
  return extension;
}
