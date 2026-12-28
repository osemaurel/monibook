import { z } from "../../deps.ts";
import { parseRequest, selectAdapter, ServiceError } from "../types.ts";
import { createOpenAiTextAdapter } from "./openai.ts";
import { createSimulatedTextAdapter } from "./simulation.ts";

export const TextRequest = z.object({
  prompt: z.string().min(1).max(200_000),
  instructions: z.string().max(20_000).optional(),
  format: z.enum(["text", "json"]).default("text"),
  /** JSON Schema the answer must follow when format is "json". */
  jsonSchema: z.record(z.string(), z.unknown()).optional(),
  maxOutputTokens: z.number().int().min(1).max(32_000).optional(),
  temperature: z.number().min(0).max(2).optional(),
  /** Images the model must look at (an ad creative, a screenshot), in addition to the prompt. */
  images: z
    .array(z.object({
      data: z.custom<Uint8Array>((value) => value instanceof Uint8Array, "bytes expected"),
      mimeType: z.string().regex(/^image\/(png|jpeg|webp|gif)$/),
    }))
    .max(6)
    .default([]),
});
export type TextRequest = z.input<typeof TextRequest>;
export type ValidTextRequest = z.output<typeof TextRequest>;

export interface TextResult {
  text: string;
  usage?: { inputTokens: number; outputTokens: number };
}

/** Audio formats a dictation may arrive in, as recorded by the browsers. */
export const DICTATION_AUDIO_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/mpeg",
  "audio/wav",
] as const;
export type DictationAudioType = (typeof DICTATION_AUDIO_TYPES)[number];
export const MAX_DICTATION_BYTES = 4 * 1024 * 1024;

export const TranscribeRequest = z.object({
  audio: z
    .custom<Uint8Array>((value) => value instanceof Uint8Array, "bytes expected")
    .refine((bytes) => bytes.length > 0 && bytes.length <= MAX_DICTATION_BYTES, "audio size"),
  mimeType: z.enum(DICTATION_AUDIO_TYPES),
  /** The language spoken, when known: it makes the transcription more accurate. */
  language: z.enum(["fr", "en"]).optional(),
});
export type TranscribeRequest = z.input<typeof TranscribeRequest>;
export type ValidTranscribeRequest = z.output<typeof TranscribeRequest>;

export interface TextAdapter {
  generate(request: ValidTextRequest): Promise<TextResult>;
  /** Speech to text. Absent when the provider cannot do it: the microphone is then not offered. */
  transcribe?(request: ValidTranscribeRequest): Promise<{ text: string }>;
}

export type StructuredTextRequest = Omit<TextRequest, "format" | "jsonSchema">;

export interface TextService {
  generate(request: TextRequest): Promise<TextResult>;
  /** Asks for a JSON answer following `schema`, then validates it. */
  generateJson<T>(request: StructuredTextRequest, schema: z.ZodType<T>): Promise<T>;
  /** Whether the configured provider turns speech into text. */
  canTranscribe(): boolean;
  /** The words of a short dictation, as written text. */
  transcribe(request: TranscribeRequest): Promise<{ text: string }>;
}

const adapters: Record<string, () => TextAdapter> = {
  simulation: createSimulatedTextAdapter,
  openai: () => createOpenAiTextAdapter(),
};

export const TEXT_ADAPTERS = Object.keys(adapters);

type JsonCheck<T> = { ok: true; data: T } | { ok: false; issues: string };

/** Reads a JSON answer (fenced or not) and validates it; the issues are written for the model to fix. */
function checkJson<T>(text: string, schema: z.ZodType<T>): JsonCheck<T> {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  let value: unknown;
  try {
    value = JSON.parse((fenced ? fenced[1] : text).trim());
  } catch {
    return { ok: false, issues: "La réponse n'est pas un JSON valide." };
  }
  const parsed = schema.safeParse(value);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, issues: z.prettifyError(parsed.error) };
}

const JSON_RULES =
  "Votre réponse est un unique objet JSON conforme au schéma fourni. Respectez exactement ses limites : " +
  "nombre d'éléments des listes (minItems, maxItems) et longueur des textes (minLength, maxLength).";

export function createTextService(
  providerName: string | undefined,
  available: Record<string, () => TextAdapter> = adapters,
): TextService {
  async function generate(request: TextRequest): Promise<TextResult> {
    const valid = parseRequest(TextRequest, request);
    return await selectAdapter("text", available, providerName).generate(valid);
  }

  function transcriber(): Required<Pick<TextAdapter, "transcribe">> | null {
    try {
      const adapter = selectAdapter("text", available, providerName);
      return adapter.transcribe ? { transcribe: adapter.transcribe.bind(adapter) } : null;
    } catch {
      return null;
    }
  }

  return {
    generate,
    canTranscribe: () => transcriber() !== null,
    async transcribe(request) {
      const valid = parseRequest(TranscribeRequest, request);
      const adapter = transcriber();
      if (!adapter) throw new ServiceError("service_unavailable", false, "text provider cannot transcribe");
      return await adapter.transcribe(valid);
    },
    async generateJson(request, schema) {
      const jsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
      const instructions = [request.instructions, JSON_RULES].filter(Boolean).join("\n");
      const first = await generate({ ...request, instructions, format: "json", jsonSchema });
      const checked = checkJson(first.text, schema);
      if (checked.ok) return checked.data;

      // One correction round: the model sees its own answer and exactly what breaks the format.
      const repaired = await generate({
        ...request,
        instructions,
        images: [],
        format: "json",
        jsonSchema,
        prompt: [
          request.prompt,
          "",
          "VOTRE RÉPONSE PRÉCÉDENTE",
          first.text,
          "",
          "ELLE NE RESPECTE PAS LE FORMAT ATTENDU :",
          checked.issues,
          "",
          "Renvoyez la réponse complète corrigée : gardez le contenu, ajustez seulement ce qui dépasse ou manque.",
        ].join("\n"),
      });
      const second = checkJson(repaired.text, schema);
      if (!second.ok) {
        throw new ServiceError("service_failed", true, `Structured answer rejected: ${second.issues}`);
      }
      return second.data;
    },
  };
}
