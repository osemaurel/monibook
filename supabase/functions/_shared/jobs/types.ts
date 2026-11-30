import { z } from "../deps.ts";
import type { EbookStore, FileStore } from "../ebook/types.ts";
import type { CreativeFetcher } from "../market/ads.ts";
import type { MarketStore } from "../market/types.ts";
import type { ProjectStore } from "../projects/types.ts";
import type { Services } from "../services/index.ts";
import type { VideoStore } from "../videos/types.ts";

export const ClaimedJob = z.object({
  id: z.uuid(),
  user_id: z.uuid(),
  project_id: z.uuid(),
  kind: z.string(),
  input: z.unknown(),
  attempts: z.number().int().min(1),
});
export type ClaimedJob = z.infer<typeof ClaimedJob>;

export interface AssetDraft {
  /** Completes the job's pending asset (see JobContext.beginAsset) instead of adding a new one. */
  id?: string;
  kind: "document" | "image" | "video" | "audio" | "text";
  /** With a stored file: describes it (format, variation…). Without: the asset itself. */
  title?: string;
  storage_path?: string;
  mime_type?: string;
  size_bytes?: number;
  content?: unknown;
}

export type JobResult =
  | { output: Record<string, unknown>; assets?: AssetDraft[] }
  /**
   * Work saved so far is kept; a later worker invocation continues the same attempt, right away or
   * after a delay (waiting for a render elsewhere).
   */
  | { continueLater: true; retryAfterSeconds?: number };

/** The asset row of a long generation, created before the work and completed with the debit. */
export interface PendingAsset {
  id: string;
  /** What the job recorded on it so far (render references, voice durations…). */
  content: Record<string, unknown>;
}

/** Domain data the executors read and write, besides the job itself. */
export interface DataAccess {
  ebooks: EbookStore;
  files: FileStore;
  projects: ProjectStore;
  /** Collected ads, niches and analyses. */
  market: MarketStore;
  /** Downloads a creative from a source's link (they expire: copied right away). */
  fetchCreative: CreativeFetcher;
  /** Video scripts, the creator's avatars and voices, the project's pictures. */
  videos: VideoStore;
}

export interface JobContext {
  jobId: string;
  kind: string;
  userId: string;
  projectId: string;
  attempt: number;
  services: Services;
  data: DataAccess;
  /** Records progress (0-99) and the current step, in French, shown to the user. */
  progress(percent: number, step: string): Promise<void>;
  sleep(ms: number): Promise<void>;
  /** Time spent in this worker invocation, to hand over before the platform time limit. */
  elapsedMs(): number;
  now(): number;
  /** The job's pending asset, created on the first call: it exists before any provider is called. */
  beginAsset(
    draft: {
      kind: AssetDraft["kind"];
      title: string;
      storage_path: string;
      content?: Record<string, unknown>;
    },
  ): Promise<PendingAsset>;
  /** Merges what was learned meanwhile into the pending asset, so a later invocation resumes from it. */
  updateAsset(content: Record<string, unknown>): Promise<void>;
}

export interface JobKindDefinition<Input> {
  input: z.ZodType<Input>;
  run(input: Input, ctx: JobContext): Promise<JobResult>;
}

export function defineJobKind<Input>(definition: JobKindDefinition<Input>): JobKindDefinition<Input> {
  return definition;
}

// deno-lint-ignore no-explicit-any
export type JobDefinitionAny = JobKindDefinition<any>;
