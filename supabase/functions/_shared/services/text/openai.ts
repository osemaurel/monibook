import { type Fetch, logUsage, openAiKey, openAiPost, setting, toBase64 } from "../openai.ts";
import { ServiceError } from "../types.ts";
import type { TextAdapter, TextResult, ValidTextRequest, ValidTranscribeRequest } from "./index.ts";

// Text through the Responses API. Model and reasoning effort are settings: OPENAI_TEXT_MODEL,
// OPENAI_TEXT_EFFORT. Temperature is not sent: reasoning models choose their own.
// Dictation through the transcription endpoint, model OPENAI_TRANSCRIBE_MODEL; if that model is
// refused, the long-standing one is tried once, so a renamed model never takes the microphone down.

export const DEFAULT_TEXT_MODEL = "gpt-6.2-sol";
const DEFAULT_EFFORT = "low";
const DEFAULT_MAX_OUTPUT = 12_000;
/** Reasoning tokens count as output: room is kept so the answer itself is never cut. */
const REASONING_HEADROOM = 4_000;
const TIMEOUT_MS = 140_000;

export const DEFAULT_TRANSCRIBE_MODEL = "gpt-4o-mini-transcribe";
const FALLBACK_TRANSCRIBE_MODEL = "whisper-1";
const TRANSCRIBE_TIMEOUT_MS = 60_000;
/** Guides spelling and punctuation: a creator describing the digital product they sell. */
const TRANSCRIBE_PROMPTS = {
  fr:
    "Un créateur décrit son produit numérique : son public, sa promesse, ses bénéfices. Ponctuation soignée.",
  en: "A creator describes their digital product: audience, promise, benefits. Careful punctuation.",
} as const;

/** The file name tells the endpoint the audio format. */
const EXTENSIONS: Record<ValidTranscribeRequest["mimeType"], string> = {
  "audio/webm": "webm",
  "audio/mp4": "mp4",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
};

interface ResponsesAnswer {
  status?: string;
  incomplete_details?: { reason?: string } | null;
  output?: { type?: string; content?: { type?: string; text?: string; refusal?: string }[] }[];
  usage?: Record<string, unknown> & { input_tokens?: number; output_tokens?: number };
}

/** The JSON Schema as sent: the meta keyword is dropped, the rest is checked again on our side. */
function cleanSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = schema;
  return rest;
}

export function readAnswer(answer: ResponsesAnswer): string {
  const parts = (answer.output ?? []).filter((item) => item.type === "message").flatMap((item) =>
    item.content ?? []
  );
  const refusal = parts.find((part) => part.type === "refusal");
  if (refusal) {
    throw new ServiceError("content_rejected", false, `refused: ${refusal.refusal ?? ""}`.slice(0, 300));
  }
  if (answer.status === "incomplete") {
    throw new ServiceError(
      "service_failed",
      true,
      `incomplete answer: ${answer.incomplete_details?.reason ?? "unknown"}`,
    );
  }
  const text = parts.filter((part) => part.type === "output_text").map((part) => part.text ?? "").join("");
  if (!text.trim()) throw new ServiceError("service_failed", true, "empty answer");
  return text;
}

export function createOpenAiTextAdapter(
  options: { apiKey?: string; model?: string; effort?: string; transcribeModel?: string; fetch?: Fetch } = {},
): TextAdapter {
  const doFetch = options.fetch ?? fetch;
  const adapter: TextAdapter = {
    async generate(request: ValidTextRequest): Promise<TextResult> {
      const key = openAiKey(options.apiKey);
      const model = options.model ?? setting("OPENAI_TEXT_MODEL", DEFAULT_TEXT_MODEL);
      const effort = options.effort ?? setting("OPENAI_TEXT_EFFORT", DEFAULT_EFFORT);
      const body = {
        model,
        store: false,
        instructions: request.instructions,
        input: [{
          role: "user",
          content: [
            { type: "input_text", text: request.prompt },
            ...request.images.map((image) => ({
              type: "input_image",
              image_url: `data:${image.mimeType};base64,${toBase64(image.data)}`,
              detail: "auto",
            })),
          ],
        }],
        reasoning: { effort },
        max_output_tokens: (request.maxOutputTokens ?? DEFAULT_MAX_OUTPUT) + REASONING_HEADROOM,
        ...(request.format === "json"
          ? {
            text: {
              format: {
                type: "json_schema",
                name: "result",
                schema: cleanSchema(request.jsonSchema ?? { type: "object" }),
                strict: false,
              },
            },
          }
          : {}),
      };
      const started = Date.now();
      const answer = await openAiPost(doFetch, "/responses", {
        key,
        body: JSON.stringify(body),
        timeoutMs: TIMEOUT_MS,
      }) as ResponsesAnswer;
      logUsage("text", model, answer.usage, Date.now() - started);
      return {
        text: readAnswer(answer),
        usage: {
          inputTokens: answer.usage?.input_tokens ?? 0,
          outputTokens: answer.usage?.output_tokens ?? 0,
        },
      };
    },

    async transcribe(request: ValidTranscribeRequest): Promise<{ text: string }> {
      const key = openAiKey(options.apiKey);
      const preferred = options.transcribeModel ??
        setting("OPENAI_TRANSCRIBE_MODEL", DEFAULT_TRANSCRIBE_MODEL);

      async function run(model: string) {
        const form = new FormData();
        form.append(
          "file",
          new Blob([new Uint8Array(request.audio)], { type: request.mimeType }),
          `dictee.${EXTENSIONS[request.mimeType]}`,
        );
        form.append("model", model);
        form.append("response_format", "json");
        if (request.language) {
          form.append("language", request.language);
          form.append("prompt", TRANSCRIBE_PROMPTS[request.language]);
        }
        const started = Date.now();
        const answer = await openAiPost(doFetch, "/audio/transcriptions", {
          key,
          body: form,
          timeoutMs: TRANSCRIBE_TIMEOUT_MS,
        }) as { text?: unknown; usage?: Record<string, unknown> };
        logUsage(
          "text",
          model,
          { bytes: request.audio.length, ...(answer.usage ?? {}) },
          Date.now() - started,
        );
        if (typeof answer.text !== "string") {
          throw new ServiceError("service_failed", true, "no transcription text");
        }
        return { text: answer.text.trim() };
      }

      try {
        return await run(preferred);
      } catch (error) {
        const refusedModel = error instanceof ServiceError &&
          /model_not_found|^openai (400|404)\b.*\bmodel\b/i.test(error.message);
        if (!refusedModel || preferred === FALLBACK_TRANSCRIBE_MODEL) throw error;
        console.warn(`transcription model ${preferred} refused, trying ${FALLBACK_TRANSCRIBE_MODEL}`);
        return await run(FALLBACK_TRANSCRIBE_MODEL);
      }
    },
  };
  // Without a key the microphone is not offered at all, rather than failing once used.
  if (!(options.apiKey ?? Deno.env.get("OPENAI_API_KEY"))) delete adapter.transcribe;
  return adapter;
}
