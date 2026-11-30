import { z } from "../_shared/deps.ts";
import { errorResponse, json, readJson } from "../_shared/http.ts";
import { renderEmail } from "../_shared/email/templates.ts";
import type { EmailAdapter } from "../_shared/services/email/index.ts";

// Sends the e-mails waiting in the outbox. Woken by the database (cron) with the runner secret.

const Body = z.strictObject({});
const BATCH = 20;

export interface OutboxEmail {
  id: number;
  to_email: string;
  template: string;
  data: unknown;
}

export interface EmailSendDeps {
  verifySecret(secret: string): Promise<boolean>;
  email(): Promise<EmailAdapter | null>;
  claim(limit: number): Promise<OutboxEmail[]>;
  finish(id: number, sent: boolean, error?: string): Promise<void>;
}

export function createEmailSendHandler(deps: EmailSendDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed", "Méthode non autorisée.");
    const secret = req.headers.get("x-job-runner-secret");
    if (!secret || !(await deps.verifySecret(secret))) {
      return errorResponse(401, "unauthorized", "Accès refusé.");
    }
    if (!Body.safeParse((await readJson(req)) ?? {}).success) {
      return errorResponse(400, "invalid_request", "La demande envoyée est invalide.");
    }

    const adapter = await deps.email();
    // Not configured: the e-mails keep waiting, they are not lost.
    if (!adapter || !adapter.configured()) return json({ sent: 0, waiting: true });

    let sent = 0;
    for (const email of await deps.claim(BATCH)) {
      const rendered = renderEmail(email.template, email.data);
      if (!rendered) {
        await deps.finish(email.id, false, `unknown template or data: ${email.template}`);
        continue;
      }
      try {
        await adapter.send({ to: email.to_email, ...rendered, idempotencyKey: `outbox-${email.id}` });
        await deps.finish(email.id, true);
        sent++;
      } catch (error) {
        await deps.finish(email.id, false, error instanceof Error ? error.message : String(error));
      }
    }
    return json({ sent });
  };
}
