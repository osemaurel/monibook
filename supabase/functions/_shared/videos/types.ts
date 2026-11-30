/** A scene as written in a script: what is shown, and what the voice says. */
export interface ScriptScene {
  on_screen: string;
  voiceover: string;
}

export interface ProjectImage {
  path: string;
  mimeType: string;
  /** Orientation of an ad visual ("square", "vertical"), when known. */
  format: string | null;
}

export interface CreatorMedia {
  name: string;
  /** Reference at the service; never sent to the browser. */
  ref: string;
}

export interface VideoStore {
  /** The summary of the project's ebook once the creator validated it (step 4 reached), else null. */
  validatedSummary(projectId: string): Promise<string | null>;
  /** One script per project: a new one replaces the previous. Returns its id. */
  saveScript(
    script: { userId: string; projectId: string; jobId: string; title: string; scenes: ScriptScene[] },
  ): Promise<string>;
  /** Finished pictures of the project, newest first. */
  projectImages(projectId: string, userId: string): Promise<ProjectImage[]>;
  /** The creator's own presenter and voices; null when not theirs or deleted. */
  avatar(userId: string, avatarId: string): Promise<CreatorMedia | null>;
  voiceClone(userId: string, voiceId: string): Promise<CreatorMedia | null>;
  /** Idempotent per job: a retried job returns the row it already saved. */
  saveAvatar(
    avatar: { userId: string; jobId: string; name: string; photoPath: string; ref: string },
  ): Promise<string>;
  saveVoiceClone(
    voice: { userId: string; jobId: string; name: string; samplePath: string; ref: string },
  ): Promise<string>;
  /** Row already saved by an earlier attempt of the job, if any. */
  savedByJob(table: "video_avatars" | "voice_clones", jobId: string): Promise<string | null>;
}
