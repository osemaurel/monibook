import { ServiceError } from "../types.ts";
import type { EmailAdapter } from "./index.ts";

// Secrets: RESEND_API_KEY and EMAIL_FROM (e.g. "Monibook <bonjour@votre-domaine>", a verified domain).

export function createResendAdapter(
  env: { get(name: string): string | undefined },
  fetcher: typeof fetch,
): EmailAdapter {
  const apiKey = env.get("RESEND_API_KEY") ?? "";
  const from = env.get("EMAIL_FROM") ?? "";
  return {
    configured: () => apiKey.length > 10 && from.includes("@"),
    async send(message) {
      let response: Response;
      try {
        response = await fetcher("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": message.idempotencyKey,
          },
          body: JSON.stringify({
            from,
            to: [message.to],
            subject: message.subject,
            html: message.html,
            text: message.text,
          }),
          signal: AbortSignal.timeout(15_000),
        });
      } catch (error) {
        throw new ServiceError("service_unavailable", true, `e-mail provider unreachable: ${String(error)}`);
      }
      if (!response.ok) {
        const detail = (await response.text().catch(() => "")).slice(0, 300);
        throw new ServiceError(
          response.status >= 500 || response.status === 429 ? "service_unavailable" : "invalid_request",
          response.status >= 500 || response.status === 429,
          `e-mail provider ${response.status}: ${detail}`,
        );
      }
    },
  };
}
