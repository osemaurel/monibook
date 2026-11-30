import { z } from "../../deps.ts";
import { type BinaryFile, parseRequest, selectAdapter, type ServiceErrorCode } from "../types.ts";
import { createMotionRenderer, type MotionRenderer } from "./motion.ts";
import { createSimulatedAvatarAdapter } from "./simulation.ts";

// Two capabilities: motion design from our own renderer (standard), and videos where a presenter
// speaks the script (premium), made by the provider chosen in settings.

export interface StockAvatar {
  id: string;
  name: string;
  /** One line, in French. */
  description: string;
  /** Picture of the presenter: a data URL, or a link to our own storage. */
  preview: string;
}

export const AvatarChoice = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("stock"), id: z.string().regex(/^[a-z0-9-]{1,60}$/) }),
  z.object({ kind: z.literal("photo"), ref: z.string().min(1).max(300) }),
]);
export type AvatarChoice = z.infer<typeof AvatarChoice>;

export const AvatarVideoRequest = z.object({
  avatar: AvatarChoice,
  /** Signed link to the speech the presenter lip-syncs. */
  audioUrl: z.url(),
  format: z.enum(["9:16", "16:9"]),
  /** Same key for the same video: a resubmission must not be made (and paid) twice. */
  idempotencyKey: z.string().min(1).max(100),
});
export type AvatarVideoRequest = z.input<typeof AvatarVideoRequest>;
export type ValidAvatarVideoRequest = z.output<typeof AvatarVideoRequest>;

export const PhotoAvatarRequest = z.object({
  name: z.string().min(1).max(60),
  photo: z.object({
    data: z.custom<Uint8Array>(
      (value) => value instanceof Uint8Array && value.byteLength > 0,
      "bytes expected",
    ),
    mimeType: z.string().regex(/^image\/(png|jpeg|webp)$/),
  }),
});
export type PhotoAvatarRequest = z.input<typeof PhotoAvatarRequest>;
export type ValidPhotoAvatarRequest = z.output<typeof PhotoAvatarRequest>;

/** Avatar videos are long-running: submit, then poll until done or failed. */
export type AvatarVideoStatus =
  | { state: "pending"; progress?: number }
  | {
    state: "done";
    video: BinaryFile;
    poster?: BinaryFile;
    durationMs?: number;
    width?: number;
    height?: number;
  }
  | { state: "failed"; reason: ServiceErrorCode; retryable: boolean };

export interface AvatarAdapter {
  avatars(): Promise<StockAvatar[]>;
  /** Returns the reference of the new presenter at the service, kept on the server only. */
  createPhotoAvatar(request: ValidPhotoAvatarRequest): Promise<{ ref: string }>;
  submit(request: ValidAvatarVideoRequest): Promise<{ taskId: string }>;
  poll(taskId: string): Promise<AvatarVideoStatus>;
}

export interface VideoService {
  motion: MotionRenderer;
  /** True while the development adapter makes the avatar videos: they are flagged as demonstrations. */
  readonly avatarSimulated: boolean;
  avatars(): Promise<StockAvatar[]>;
  createPhotoAvatar(request: PhotoAvatarRequest): Promise<{ ref: string }>;
  submitAvatarVideo(request: AvatarVideoRequest): Promise<{ taskId: string }>;
  pollAvatarVideo(taskId: string): Promise<AvatarVideoStatus>;
}

const adapters: Record<string, () => AvatarAdapter> = {
  simulation: createSimulatedAvatarAdapter,
};

export const VIDEO_ADAPTERS = Object.keys(adapters);

export function createVideoService(
  providerName: string | undefined,
  motion: MotionRenderer = createMotionRenderer(),
): VideoService {
  const adapter = () => selectAdapter("video", adapters, providerName);
  return {
    motion,
    avatarSimulated: providerName === "simulation",
    avatars: () => adapter().avatars(),
    async createPhotoAvatar(request) {
      return await adapter().createPhotoAvatar(parseRequest(PhotoAvatarRequest, request));
    },
    async submitAvatarVideo(request) {
      return await adapter().submit(parseRequest(AvatarVideoRequest, request));
    },
    pollAvatarVideo: (taskId) => adapter().poll(taskId),
  };
}
