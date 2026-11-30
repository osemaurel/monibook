import type { JobDefinitionAny } from "../../types.ts";
import { videoAvatar } from "./avatar.ts";
import { videoMotion } from "./motion.ts";
import { videoScript } from "./script.ts";
import { avatarCreate, voiceClone } from "./sources.ts";

/**
 * Video module: run by the media-run worker (private.job_worker routes these kinds to it), so that
 * renders and providers that make jobs wait never hold up the other generations.
 */
export const MEDIA_JOB_KINDS: Record<string, JobDefinitionAny> = {
  video_script: videoScript,
  video_motion: videoMotion,
  video_avatar: videoAvatar,
  avatar_create: avatarCreate,
  voice_clone: voiceClone,
};
