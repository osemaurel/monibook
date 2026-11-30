import { ServiceError } from "../types.ts";
import { createSasPayAdapter } from "./saspay.ts";

// Payments go through the provider chosen in settings (providers.payment). There is no simulated
// provider: without a configured adapter, nothing can be bought and the purchase screens stay hidden.

export interface CheckoutRequest {
  /** Our payment id, kept by the provider with the session. */
  paymentId: string;
  amountFcfa: number;
  currency: "XOF" | "XAF";
  description: string;
  customer: { email: string; name: string };
  /** Where the browser comes back; it only shows the status, it never credits anything. */
  returnUrl: string;
}

export interface CheckoutSession {
  sessionId: string;
  checkoutUrl: string;
}

export type SessionState = "paid" | "pending" | "expired" | "cancelled";

export interface SessionStatus {
  state: SessionState;
  amountFcfa: number | null;
  currency: string | null;
  transaction: string | null;
}

export interface WebhookCheck {
  verified: boolean;
  /** Why it was refused, for the logs. */
  reason?: string;
  event?: string;
  /** Amount the notification is about, when it says it, to narrow the reconciliation. */
  amountFcfa?: number | null;
}

export interface PaymentAdapter {
  /** True once its secrets are set. */
  configured(): boolean;
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>;
  /** Status asked to the provider's API: the only source of truth for crediting. */
  getSession(sessionId: string): Promise<SessionStatus>;
  verifyWebhook(rawBody: string, headers: Headers, nowSeconds: number): Promise<WebhookCheck>;
}

type Env = { get(name: string): string | undefined };
type Fetch = typeof fetch;

const adapters: Record<string, (env: Env, fetcher: Fetch) => PaymentAdapter> = {
  saspay: createSasPayAdapter,
};

export const PAYMENT_ADAPTERS = Object.keys(adapters);

export function createPaymentService(
  providerName: string | undefined,
  env: Env = Deno.env,
  fetcher: Fetch = fetch,
): PaymentAdapter | null {
  const factory = providerName ? adapters[providerName] : undefined;
  return factory ? factory(env, fetcher) : null;
}

/** An amount the provider sends as a decimal string ("10000.00"), as whole FCFA; null if not whole. */
export function wholeFcfa(value: unknown): number | null {
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value : "";
  if (!/^\d{1,9}(\.0{1,2})?$/.test(text.trim())) return null;
  return Number.parseInt(text, 10);
}

export { ServiceError };
