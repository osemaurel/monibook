import { z } from "../../deps.ts";
import { type BinaryFile, parseRequest, selectAdapter } from "../types.ts";
import { createSimulatedVoiceAdapter } from "./simulation.ts";

/** A voice of the catalogue (Monibook id, mapped by each adapter), or a voice cloned for a user. */
export const VoiceChoice = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("stock"), id: z.string().regex(/^[a-z]{2}-[a-z0-9-]{1,40}$/) }),
  z.object({ kind: z.literal("clone"), ref: z.string().min(1).max(300) }),
]);
export type VoiceChoice = z.infer<typeof VoiceChoice>;

export const VoiceRequest = z.object({
  text: z.string().min(1).max(5_000),
  voice: VoiceChoice,
  language: z.enum(["fr", "en"]).default("fr"),
  speed: z.number().min(0.5).max(2).default(1),
});
export type VoiceRequest = z.input<typeof VoiceRequest>;
export type ValidVoiceRequest = z.output<typeof VoiceRequest>;

export const CloneRequest = z.object({
  name: z.string().min(1).max(60),
  sample: z.object({
    data: z.custom<Uint8Array>(
      (value) => value instanceof Uint8Array && value.byteLength > 0,
      "bytes expected",
    ),
    mimeType: z.string().regex(/^audio\//),
  }),
  language: z.enum(["fr", "en"]).default("fr"),
});
export type CloneRequest = z.input<typeof CloneRequest>;
export type ValidCloneRequest = z.output<typeof CloneRequest>;

export interface VoiceResult {
  audio: BinaryFile;
  /** Length of the speech, used to time the video around it. */
  durationMs: number;
}

export interface StockVoice {
  id: string;
  name: string;
  language: "fr" | "en";
  gender: "female" | "male";
  /** One line, in French. */
  description: string;
}

export interface VoiceAdapter {
  voices(): Promise<StockVoice[]>;
  synthesize(request: ValidVoiceRequest): Promise<VoiceResult>;
  /** Returns the reference of the new voice at the service, kept on the server only. */
  clone(request: ValidCloneRequest): Promise<{ ref: string }>;
}

export interface VoiceService {
  /** True while the development adapter answers: results are placeholders and are flagged as such. */
  readonly simulated: boolean;
  voices(): Promise<StockVoice[]>;
  synthesize(request: VoiceRequest): Promise<VoiceResult>;
  clone(request: CloneRequest): Promise<{ ref: string }>;
}

const adapters: Record<string, () => VoiceAdapter> = {
  simulation: createSimulatedVoiceAdapter,
};

export const VOICE_ADAPTERS = Object.keys(adapters);

export function createVoiceService(providerName: string | undefined): VoiceService {
  const adapter = () => selectAdapter("voice", adapters, providerName);
  return {
    simulated: providerName === "simulation",
    voices: () => adapter().voices(),
    async synthesize(request) {
      return await adapter().synthesize(parseRequest(VoiceRequest, request));
    },
    async clone(request) {
      return await adapter().clone(parseRequest(CloneRequest, request));
    },
  };
}
