import { createResendAdapter } from "./resend.ts";

// Transactional e-mails go through the provider chosen in settings (providers.email). Without a
// configured adapter they wait in the outbox, nothing is lost.

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Same key, same e-mail: a retried send is not delivered twice. */
  idempotencyKey: string;
}

export interface EmailAdapter {
  configured(): boolean;
  send(message: EmailMessage): Promise<void>;
}

type Env = { get(name: string): string | undefined };

const adapters: Record<string, (env: Env, fetcher: typeof fetch) => EmailAdapter> = {
  resend: createResendAdapter,
};

export const EMAIL_ADAPTERS = Object.keys(adapters);

export function createEmailService(
  providerName: string | undefined,
  env: Env = Deno.env,
  fetcher: typeof fetch = fetch,
): EmailAdapter | null {
  const factory = providerName ? adapters[providerName] : undefined;
  return factory ? factory(env, fetcher) : null;
}
