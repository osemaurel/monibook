import { ServiceError } from "../types.ts";
import type { CheckoutRequest, PaymentAdapter, SessionState } from "./index.ts";
import { wholeFcfa } from "./index.ts";

// Hosted checkout sessions. Secrets: SASPAY_API_KEY (sk_test_… for the sandbox, sk_live_…) and
// SASPAY_WEBHOOK_SECRET (signing secret of the dashboard webhook).

const LIVE_API = "https://api.saspay.me/api/v1";
const SANDBOX_API = "https://sandbox-api.saspay.me/api/v1";
/** The only pages the customer may be sent to. */
const CHECKOUT_HOSTS = ["pay.saspay.me", "sandbox-checkout.saspay.me"];
const TOLERANCE_SECONDS = 300;
/** Long enough to choose a means of payment and confirm on the phone. */
const SESSION_MINUTES = 120;

type Env = { get(name: string): string | undefined };

function hex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function sessionState(status: unknown, transactionStatus: unknown): SessionState {
  if (status === "PAID" && transactionStatus === "SUCCESS") return "paid";
  if (status === "EXPIRED") return "expired";
  if (status === "CANCELLED") return "cancelled";
  return "pending";
}

export function createSasPayAdapter(env: Env, fetcher: typeof fetch): PaymentAdapter {
  const apiKey = env.get("SASPAY_API_KEY") ?? "";
  const webhookSecret = env.get("SASPAY_WEBHOOK_SECRET") ?? "";
  // The environment follows the key: a test key never reaches the live API, where it would move real money.
  const base = apiKey.startsWith("sk_test_") ? SANDBOX_API : LIVE_API;

  async function call(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
  ): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      response = await fetcher(`${base}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      throw new ServiceError("service_unavailable", true, `payment provider unreachable: ${String(error)}`);
    }
    const text = await response.text();
    if (response.status === 401 || response.status === 403) {
      throw new ServiceError(
        "service_unavailable",
        false,
        `payment provider refused the key: ${response.status} ${text.slice(0, 300)}`,
      );
    }
    if (response.status === 429 || response.status >= 500) {
      throw new ServiceError("service_unavailable", true, `payment provider ${response.status}`);
    }
    if (!response.ok) {
      throw new ServiceError(
        "invalid_request",
        false,
        `payment provider ${response.status}: ${text.slice(0, 300)}`,
      );
    }
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new ServiceError("service_failed", true, "payment provider answered without JSON");
    }
  }

  return {
    configured: () => apiKey.startsWith("sk_") && webhookSecret.length >= 16,

    async createCheckout(request: CheckoutRequest) {
      const session = await call("POST", "/checkout-sessions/", {
        amount: `${request.amountFcfa}.00`,
        currency: request.currency,
        description: request.description.slice(0, 200),
        customer_email: request.customer.email,
        customer_name: request.customer.name.slice(0, 100),
        return_url: request.returnUrl,
        metadata: { payment_id: request.paymentId },
        // The customer pays exactly the price shown in Monibook.
        fee_charge_mode: "DEDUCTED",
        expires_at: new Date(Date.now() + SESSION_MINUTES * 60_000).toISOString(),
      });
      const id = typeof session.id === "string" ? session.id : "";
      const url = typeof session.checkout_url === "string" ? session.checkout_url : "";
      let host = "";
      try {
        const parsed = new URL(url);
        host = parsed.protocol === "https:" ? parsed.hostname : "";
      } catch {
        host = "";
      }
      if (!id || !CHECKOUT_HOSTS.includes(host)) {
        throw new ServiceError("service_failed", false, "unexpected checkout session");
      }
      return { sessionId: id, checkoutUrl: url };
    },

    async getSession(sessionId) {
      const path = `/checkout-sessions/${encodeURIComponent(sessionId)}`;
      // The status endpoint asks the gateway again; the detail gives the amount and the currency.
      const status = await call("GET", `${path}/status/`);
      const detail = await call("GET", `${path}/`);
      return {
        state: sessionState(status.status, status.transaction_status),
        amountFcfa: wholeFcfa(detail.amount),
        currency: typeof detail.currency === "string" ? detail.currency : null,
        transaction: String(status.transaction_reference ?? status.transaction_id ?? "") || null,
      };
    },

    async verifyWebhook(rawBody, headers, nowSeconds) {
      if (!webhookSecret) return { verified: false, reason: "not_configured" };
      const signature = (headers.get("x-webhook-signature") ?? "").trim().toLowerCase();
      const timestamp = (headers.get("x-webhook-timestamp") ?? "").trim();
      if (!/^[0-9a-f]{64}$/.test(signature) || !/^\d{1,12}$/.test(timestamp)) {
        return { verified: false, reason: "missing_signature" };
      }
      if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_SECONDS) {
        return { verified: false, reason: "stale_timestamp" };
      }
      const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(webhookSecret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
      );
      const expected = hex(
        await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${rawBody}`)),
      );
      if (!sameText(expected, signature)) return { verified: false, reason: "bad_signature" };

      let payload: { event?: unknown; data?: { amount?: unknown } } = {};
      try {
        payload = JSON.parse(rawBody);
      } catch {
        return { verified: false, reason: "invalid_json" };
      }
      return {
        verified: true,
        event: typeof payload.event === "string"
          ? payload.event.slice(0, 60)
          : headers.get("x-webhook-event")?.slice(0, 60),
        amountFcfa: wholeFcfa(payload.data?.amount),
      };
    },
  };
}
