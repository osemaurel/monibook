import { z } from "../_shared/deps.ts";
import { corsHeaders, errorResponse, json } from "../_shared/http.ts";
import {
  DICTATION_AUDIO_TYPES,
  type DictationAudioType,
  MAX_DICTATION_BYTES,
} from "../_shared/services/text/index.ts";
import { ServiceError } from "../_shared/services/types.ts";

// Dictation: the creator speaks instead of typing, in the forms. A short recording (two minutes at
// most) is turned into text while the creator waits, then forgotten: it is the creator's own words,
// nothing is generated or stored, so no job and no credits. A quota per account bounds the cost.

const StatusBody = z.strictObject({ action: z.literal("status") });

const Fields = z.object({
  audio: z.instanceof(File),
  language: z.enum(["fr", "en"]).optional(),
});

/** « audio/webm;codecs=opus » → « audio/webm »; the m4a and x-wav names of some browsers too. */
export function audioType(raw: string): DictationAudioType | null {
  const base = raw.split(";")[0].trim().toLowerCase();
  const alias: Record<string, DictationAudioType> = {
    "audio/x-m4a": "audio/mp4",
    "audio/m4a": "audio/mp4",
    "audio/x-wav": "audio/wav",
    "audio/wave": "audio/wav",
    "audio/mp3": "audio/mpeg",
  };
  const type = alias[base] ?? base;
  return (DICTATION_AUDIO_TYPES as readonly string[]).includes(type) ? (type as DictationAudioType) : null;
}

export type DictationClaim = "ok" | "access_denied" | "quota_exceeded";

export interface DictationDeps {
  /** User id from the verified bearer token, or null. Never from the body. */
  authenticate(req: Request): Promise<string | null>;
  /** Whether the text service can transcribe right now; the microphone is shown only then. */
  available(): Promise<boolean>;
  /** Checks access and counts the dictation against the account's quota. */
  claim(userId: string): Promise<DictationClaim>;
  transcribe(audio: Uint8Array, mimeType: DictationAudioType, language?: "fr" | "en"): Promise<string>;
}

const UNAVAILABLE = "La dictée est momentanément indisponible. Vous pouvez écrire votre réponse.";

export function createDictationHandler(deps: DictationDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed", "Méthode non autorisée.");

    const userId = await deps.authenticate(req);
    if (!userId) {
      return errorResponse(401, "unauthorized", "Votre session a expiré. Veuillez vous reconnecter.");
    }

    const contentType = req.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        body = undefined;
      }
      if (!StatusBody.safeParse(body).success) {
        return errorResponse(400, "invalid_request", "La demande envoyée est invalide.");
      }
      try {
        return json({ available: await deps.available() });
      } catch (error) {
        console.error("dictation status failed", error);
        return json({ available: false });
      }
    }

    // The size is checked before the body is read, then again on the file itself.
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MAX_DICTATION_BYTES + 64 * 1024) return tooLong();

    let fields: z.infer<typeof Fields>;
    try {
      const form = await req.formData();
      const parsed = Fields.safeParse({
        audio: form.get("audio"),
        language: form.get("language") ?? undefined,
      });
      if (!parsed.success) throw new Error("invalid fields");
      fields = parsed.data;
    } catch {
      return errorResponse(400, "invalid_request", "L'enregistrement envoyé est invalide.");
    }
    if (fields.audio.size > MAX_DICTATION_BYTES) return tooLong();
    const mimeType = audioType(fields.audio.type);
    if (!mimeType || fields.audio.size === 0) {
      return errorResponse(400, "invalid_request", "L'enregistrement envoyé est invalide.");
    }

    const claim = await deps.claim(userId).catch((error) => {
      console.error("dictation claim failed", error);
      return null;
    });
    if (claim === "access_denied") {
      return errorResponse(403, "access_denied", "Votre compte n'a pas accès à Monibook.");
    }
    if (claim === "quota_exceeded") {
      return errorResponse(
        429,
        "quota_exceeded",
        "Vous avez beaucoup dicté ces dernières heures. Réessayez un peu plus tard, ou écrivez votre réponse.",
      );
    }
    if (claim !== "ok") return errorResponse(503, "unavailable", UNAVAILABLE);

    try {
      const audio = new Uint8Array(await fields.audio.arrayBuffer());
      const text = await deps.transcribe(audio, mimeType, fields.language);
      if (!text.trim()) {
        return errorResponse(
          422,
          "nothing_heard",
          "Nous n'avons rien entendu. Parlez près du micro, puis réessayez.",
        );
      }
      return json({ text: text.trim() });
    } catch (error) {
      console.error(
        "dictation failed",
        error instanceof ServiceError ? `${error.code}: ${error.message}` : error,
      );
      if (error instanceof ServiceError && error.code === "invalid_request") {
        return errorResponse(400, "invalid_request", "L'enregistrement n'a pas pu être lu. Réessayez.");
      }
      return errorResponse(503, "unavailable", UNAVAILABLE);
    }
  };
}

function tooLong(): Response {
  return errorResponse(413, "too_long", "Votre message est trop long : deux minutes au maximum.");
}
