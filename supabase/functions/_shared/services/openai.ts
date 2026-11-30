import { ServiceError } from "./types.ts";

// Shared by the OpenAI adapters of the text and image services. The key is the Edge Function secret
// OPENAI_API_KEY. The models are plain settings (OPENAI_TEXT_MODEL, OPENAI_IMAGE_MODEL…), so they can
// change without a new deployment.

export const OPENAI_API = "https://api.openai.com/v1";

export type Fetch = typeof fetch;

export function openAiKey(explicit?: string): string {
  const key = explicit ?? Deno.env.get("OPENAI_API_KEY");
  if (!key) throw new ServiceError("service_unavailable", false, "OPENAI_API_KEY is not set");
  return key;
}

export function setting(name: string, fallback: string): string {
  return Deno.env.get(name)?.trim() || fallback;
}

/** An HTTP failure as a service error. The provider's message goes to the server logs only. */
export async function openAiError(response: Response): Promise<ServiceError> {
  const raw = await response.text().catch(() => "");
  let code = "";
  let message = raw.slice(0, 400);
  try {
    const body = JSON.parse(raw) as { error?: { code?: unknown; type?: unknown; message?: unknown } };
    code = String(body.error?.code ?? body.error?.type ?? "");
    if (typeof body.error?.message === "string") message = body.error.message.slice(0, 400);
  } catch {
    // Not JSON: the raw text is kept.
  }
  const detail = `openai ${response.status}${code ? ` ${code}` : ""}: ${message}`;
  if (response.status === 401 || response.status === 403) {
    return new ServiceError("service_unavailable", false, detail);
  }
  if (response.status === 404 || code === "model_not_found") {
    return new ServiceError("service_unavailable", false, detail);
  }
  // An exhausted quota does not come back by retrying; a rate limit does.
  if (response.status === 429) {
    return new ServiceError("service_unavailable", code !== "insufficient_quota", detail);
  }
  if (response.status >= 500) return new ServiceError("service_failed", true, detail);
  if (/moderation|safety|content_policy/i.test(code)) {
    return new ServiceError("content_rejected", false, detail);
  }
  return new ServiceError("invalid_request", false, detail);
}

export async function openAiPost(
  doFetch: Fetch,
  path: string,
  options: { key: string; body: string | FormData; timeoutMs: number },
): Promise<unknown> {
  let response: Response;
  try {
    response = await doFetch(`${OPENAI_API}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.key}`,
        ...(typeof options.body === "string" ? { "Content-Type": "application/json" } : {}),
      },
      body: options.body,
      signal: AbortSignal.timeout(options.timeoutMs),
    });
  } catch (error) {
    throw new ServiceError(
      "service_failed",
      true,
      `openai unreachable: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!response.ok) throw await openAiError(response);
  try {
    return await response.json();
  } catch {
    throw new ServiceError("service_failed", true, "openai answer is not JSON");
  }
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** One line per call in the function logs: what each generation really costs. */
export function logUsage(
  service: "text" | "image",
  model: string,
  usage: Record<string, unknown> | undefined,
  ms: number,
) {
  console.log(JSON.stringify({ usage: service, model, ms, ...(usage ?? {}) }));
}
