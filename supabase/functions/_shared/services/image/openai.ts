import { type Fetch, fromBase64, logUsage, openAiKey, openAiPost, setting } from "../openai.ts";
import { ServiceError } from "../types.ts";
import type { ImageAdapter, ImageResult, ValidImageRequest } from "./index.ts";

// Images through the Images API: a generation, or an edit when reference images are given (style
// reference, product cover). Settings: OPENAI_IMAGE_MODEL, OPENAI_IMAGE_QUALITY. JPEG output keeps the
// files light for slow connections while staying accepted by every ad platform.

export const DEFAULT_IMAGE_MODEL = "gpt-image-2.6-sunburst";
const DEFAULT_QUALITY = "medium";
const OUTPUT_COMPRESSION = "90";
const TIMEOUT_MS = 140_000;

interface ImagesAnswer {
  data?: { b64_json?: string }[];
  usage?: Record<string, unknown>;
}

/**
 * The size sent for a requested width and height. The newest models take any size in multiples of
 * 16 (1080 x 1920 becomes 1088 x 1920); the older ones only three sizes, chosen by orientation.
 */
export function imageSize(model: string, width: number, height: number): string {
  if (/^gpt-image-2/.test(model)) {
    const round = (n: number) => Math.max(256, Math.round(n / 16) * 16);
    return `${round(width)}x${round(height)}`;
  }
  const ratio = width / height;
  return ratio > 1.2 ? "1536x1024" : ratio < 0.83 ? "1024x1536" : "1024x1024";
}

const SENDABLE = new Set(["image/png", "image/jpeg", "image/webp"]);

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** The attached images are named in the prompt, in the order they are sent. */
function promptWithReferences(request: ValidImageRequest): string {
  if (request.referenceImages.length === 0) return request.prompt;
  const roles = request.referenceImages.map((ref, i) =>
    ref.role === "style"
      ? `Image jointe ${i + 1} : référence de style (couleurs, ambiance, composition). Ne pas la recopier.`
      : `Image jointe ${
        i + 1
      } : le produit à montrer tel quel (couverture de l'ebook), sans en modifier le texte.`
  );
  return `${roles.join("\n")}\n\n${request.prompt}`;
}

export function createOpenAiImageAdapter(
  options: { apiKey?: string; model?: string; quality?: string; fetch?: Fetch } = {},
): ImageAdapter {
  const doFetch = options.fetch ?? fetch;
  return {
    async generate(request: ValidImageRequest): Promise<ImageResult> {
      const key = openAiKey(options.apiKey);
      const model = options.model ?? setting("OPENAI_IMAGE_MODEL", DEFAULT_IMAGE_MODEL);
      const quality = options.quality ?? setting("OPENAI_IMAGE_QUALITY", DEFAULT_QUALITY);
      const size = imageSize(model, request.width, request.height);
      // Only bitmap references can be sent; a vector cover is left out rather than failing the image.
      const references = request.referenceImages.filter((ref) => SENDABLE.has(ref.mimeType));
      if (references.length < request.referenceImages.length) {
        console.log(
          JSON.stringify({
            message: "image reference left out",
            types: request.referenceImages.map((r) => r.mimeType),
          }),
        );
      }
      const prompt = promptWithReferences({ ...request, referenceImages: references });
      const started = Date.now();

      let answer: ImagesAnswer;
      if (references.length === 0) {
        answer = await openAiPost(doFetch, "/images/generations", {
          key,
          timeoutMs: TIMEOUT_MS,
          body: JSON.stringify({
            model,
            prompt,
            n: request.count,
            size,
            quality,
            output_format: "jpeg",
            output_compression: Number(OUTPUT_COMPRESSION),
          }),
        }) as ImagesAnswer;
      } else {
        const form = new FormData();
        form.append("model", model);
        form.append("prompt", prompt);
        form.append("n", String(request.count));
        form.append("size", size);
        form.append("quality", quality);
        form.append("output_format", "jpeg");
        form.append("output_compression", OUTPUT_COMPRESSION);
        references.forEach((ref, i) => {
          const blob = new Blob([ref.data as Uint8Array<ArrayBuffer>], { type: ref.mimeType });
          form.append("image[]", blob, `reference-${i + 1}.${EXTENSIONS[ref.mimeType] ?? "png"}`);
        });
        answer = await openAiPost(doFetch, "/images/edits", {
          key,
          timeoutMs: TIMEOUT_MS,
          body: form,
        }) as ImagesAnswer;
      }
      logUsage("image", model, answer.usage, Date.now() - started);

      const images = (answer.data ?? []).flatMap((item) =>
        item.b64_json ? [{ data: fromBase64(item.b64_json), mimeType: "image/jpeg" }] : []
      );
      if (images.length === 0) throw new ServiceError("service_failed", true, "no image in the answer");
      return { images };
    },
  };
}
