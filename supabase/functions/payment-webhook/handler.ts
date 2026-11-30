import type { PaymentAdapter } from "../_shared/services/payment/index.ts";

// The payment provider's notification. It is only a signal: once its signature is checked, the
// pending payments are asked again to the provider's API, and only a payment the API says is paid
// is credited (by confirm_payment, which also checks the amount). Never anything from a browser.

const MAX_BODY_BYTES = 64 * 1024;

export interface PendingPayment {
  id: string;
  provider_session: string;
  amount_fcfa: number;
}

export interface WebhookDeps {
  payment(): Promise<{ provider: string; adapter: PaymentAdapter } | null>;
  /** Recent pending payments of this provider, newest first; filtered by amount when given. */
  pending(provider: string, amountFcfa: number | null): Promise<PendingPayment[]>;
  confirm(
    paymentId: string,
    amountFcfa: number | null,
    currency: string | null,
    transaction: string | null,
  ): Promise<string>;
  close(paymentId: string, reason: string): Promise<void>;
  log(provider: string, event: string | null, verified: boolean, outcome: string): Promise<void>;
  nowSeconds(): number;
}

export function createWebhookHandler(deps: WebhookDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
    const payment = await deps.payment();
    if (!payment || !payment.adapter.configured()) return new Response("not configured", { status: 503 });

    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return new Response("too large", { status: 413 });
    const check = await payment.adapter.verifyWebhook(raw, req.headers, deps.nowSeconds());
    if (!check.verified) {
      await deps.log(payment.provider, check.event ?? null, false, check.reason ?? "rejected");
      return new Response("invalid signature", { status: 401 });
    }
    if (!check.event?.startsWith("transaction.")) {
      await deps.log(payment.provider, check.event ?? null, true, "ignored");
      return new Response("ok", { status: 200 });
    }

    // Narrowed by amount when the notification gives one; otherwise (or if nothing matches) all recent ones.
    let candidates = check.amountFcfa ? await deps.pending(payment.provider, check.amountFcfa) : [];
    if (candidates.length === 0) candidates = await deps.pending(payment.provider, null);

    const counts = { paid: 0, closed: 0, waiting: 0 };
    try {
      for (const candidate of candidates) {
        const status = await payment.adapter.getSession(candidate.provider_session);
        if (status.state === "paid") {
          const result = await deps.confirm(
            candidate.id,
            status.amountFcfa,
            status.currency,
            status.transaction,
          );
          if (result === "paid") counts.paid++;
          else counts.closed++;
        } else if (status.state === "expired" || status.state === "cancelled") {
          await deps.close(candidate.id, status.state);
          counts.closed++;
        } else {
          counts.waiting++;
        }
      }
    } catch (error) {
      console.error("payment-webhook: reconciliation failed", error);
      await deps.log(payment.provider, check.event, true, `provider_error after paid:${counts.paid}`);
      // The provider sends the notification again later.
      return new Response("retry later", { status: 502 });
    }
    await deps.log(
      payment.provider,
      check.event,
      true,
      `paid:${counts.paid} closed:${counts.closed} waiting:${counts.waiting}`,
    );
    return new Response("ok", { status: 200 });
  };
}
