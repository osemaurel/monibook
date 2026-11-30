import { z } from "../../../deps.ts";
import { loadOwnedProject } from "../../../projects/context.ts";
import { MAX_VOICEOVER_CHARS, SCRIPT_LENGTHS, voiceoverLength } from "../../../videos/config.ts";
import { scriptPrompt } from "../../../videos/prompts.ts";
import { JobError } from "../../errors.ts";
import { VideoScriptInput } from "../../inputs-videos.ts";
import { defineJobKind } from "../../types.ts";

function scriptSchema(scenes: number) {
  return z.object({
    title: z.string().trim().min(1).max(120),
    scenes: z
      .array(
        z.object({
          on_screen: z.string().trim().min(1).max(90),
          voiceover: z.string().trim().min(1).max(500),
        }),
      )
      .min(scenes)
      .max(scenes),
  });
}

/**
 * Writes the video script from the validated summary of the project's ebook and saves it as the
 * project's script, which the creator then edits before launching a video.
 */
export const videoScript = defineJobKind({
  input: VideoScriptInput,
  async run(input, ctx) {
    const project = await loadOwnedProject(ctx);
    const summary = await ctx.data.videos.validatedSummary(ctx.projectId);
    if (!summary) throw new JobError("summary_not_validated", false);

    await ctx.progress(10, "Lecture du résumé de l'ebook");
    const { scenes } = SCRIPT_LENGTHS[input.length];
    const { prompt, instructions } = scriptPrompt({
      project,
      summary,
      length: input.length,
      instructions: input.instructions,
    });
    await ctx.progress(25, "Écriture du script");
    const script = await ctx.services.text.generateJson({ prompt, instructions }, scriptSchema(scenes));
    if (voiceoverLength(script.scenes) > MAX_VOICEOVER_CHARS) {
      throw new JobError("generation_failed", true, "script voice-over too long");
    }

    await ctx.progress(90, "Enregistrement du script");
    const scriptId = await ctx.data.videos.saveScript({
      userId: ctx.userId,
      projectId: ctx.projectId,
      jobId: ctx.jobId,
      title: script.title,
      scenes: script.scenes,
    });
    return { output: { script_id: scriptId, scenes: script.scenes.length, length: input.length } };
  },
});
