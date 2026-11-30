import { assert, assertEquals, assertFalse, assertMatch, assertStringIncludes } from "@std/assert";
import { renderEmail } from "../_shared/email/templates.ts";
import { ADS_ADAPTERS } from "../_shared/services/ads/index.ts";
import { EMAIL_ADAPTERS, type EmailAdapter } from "../_shared/services/email/index.ts";
import { createResendAdapter } from "../_shared/services/email/resend.ts";
import { IMAGE_ADAPTERS } from "../_shared/services/image/index.ts";
import {
  createPaymentService,
  PAYMENT_ADAPTERS,
  type PaymentAdapter,
  wholeFcfa,
} from "../_shared/services/payment/index.ts";
import { TEXT_ADAPTERS } from "../_shared/services/text/index.ts";
import { VIDEO_ADAPTERS } from "../_shared/services/video/index.ts";
import { VOICE_ADAPTERS } from "../_shared/services/voice/index.ts";
import { createEmailSendHandler, type OutboxEmail } from "../email-send/handler.ts";
import { createWebhookHandler, type PendingPayment } from "../payment-webhook/handler.ts";
import { createPaymentsHandler, PaymentRejected, type StoredPayment } from "../payments/handler.ts";

const SECRET = "whsec_0123456789abcdef0123";
const env = (key: string) => ({
  get: (name: string) => ({ SASPAY_API_KEY: key, SASPAY_WEBHOOK_SECRET: SECRET })[name],
});

interface Call {
  url: string;
  method: string;
  headers: Headers;
  body: unknown;
}

function recordingFetch(answers: ((call: Call) => Response)[]) {
  const calls: Call[] = [];
  const fetcher = ((input: string | URL | Request, init?: RequestInit) => {
    const call = {
      url: String(input),
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    const answer = answers[Math.min(calls.length - 1, answers.length - 1)];
    return Promise.resolve(answer(call));
  }) as typeof fetch;
  return { calls, fetcher };
}

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function sign(timestamp: string, body: string, secret = SECRET) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`)),
  );
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// --- Payment provider

Deno.test("payment: the checkout session asks exactly our price, in the sandbox for a test key", async () => {
  const { calls, fetcher } = recordingFetch([
    () =>
      jsonResponse({
        id: "sess-1",
        checkout_url: "https://sandbox-checkout.saspay.me/checkout/abc",
        status: "PENDING",
      }, 201),
  ]);
  const adapter = createPaymentService("saspay", env("sk_test_abc"), fetcher)!;
  assert(adapter.configured());
  const session = await adapter.createCheckout({
    paymentId: "pay-1",
    amountFcfa: 10000,
    currency: "XOF",
    description: "Monibook · Accès",
    customer: { email: "awa@example.test", name: "Awa" },
    returnUrl: "https://monibook.test/paiement/retour?paiement=pay-1",
  });
  assertEquals(session, {
    sessionId: "sess-1",
    checkoutUrl: "https://sandbox-checkout.saspay.me/checkout/abc",
  });
  assertEquals(calls[0].url, "https://sandbox-api.saspay.me/api/v1/checkout-sessions/");
  assertEquals(calls[0].method, "POST");
  assertEquals(calls[0].headers.get("authorization"), "Bearer sk_test_abc");
  const body = calls[0].body as Record<string, unknown>;
  assertEquals(body.amount, "10000.00");
  assertEquals(body.currency, "XOF");
  assertEquals(body.fee_charge_mode, "DEDUCTED");
  assertEquals(body.metadata, { payment_id: "pay-1" });

  const live = recordingFetch([
    () => jsonResponse({ id: "s", checkout_url: "https://pay.saspay.me/checkout/x" }, 201),
  ]);
  await createPaymentService("saspay", env("sk_live_abc"), live.fetcher)!.createCheckout({
    paymentId: "p",
    amountFcfa: 100,
    currency: "XOF",
    description: "d",
    customer: { email: "a@b.c", name: "A" },
    returnUrl: "https://x.test/r",
  });
  assertEquals(live.calls[0].url, "https://api.saspay.me/api/v1/checkout-sessions/");
});

Deno.test("payment: the customer is never sent to a page outside the provider's checkout", async () => {
  const { fetcher } = recordingFetch([
    () => jsonResponse({ id: "s", checkout_url: "https://evil.example/pay" }, 201),
  ]);
  const adapter = createPaymentService("saspay", env("sk_test_abc"), fetcher)!;
  let refused = false;
  try {
    await adapter.createCheckout({
      paymentId: "p",
      amountFcfa: 100,
      currency: "XOF",
      description: "d",
      customer: { email: "a@b.c", name: "A" },
      returnUrl: "https://x.test/r",
    });
  } catch {
    refused = true;
  }
  assert(refused);
});

Deno.test("payment: only PAID with a successful transaction counts as paid, with the amount from the provider", async () => {
  const states: [Record<string, unknown>, string][] = [
    [{ status: "PAID", transaction_status: "SUCCESS", transaction_reference: "TXN-1" }, "paid"],
    [{ status: "PAID", transaction_status: "FAILED" }, "pending"],
    [{ status: "PENDING" }, "pending"],
    [{ status: "EXPIRED" }, "expired"],
    [{ status: "CANCELLED" }, "cancelled"],
  ];
  for (const [status, expected] of states) {
    const { calls, fetcher } = recordingFetch([
      () => jsonResponse(status),
      () => jsonResponse({ amount: "10000.00", currency: "XOF" }),
    ]);
    const result = await createPaymentService("saspay", env("sk_test_abc"), fetcher)!.getSession("sess-1");
    assertEquals(result.state, expected);
    assertEquals(result.amountFcfa, 10000);
    assertEquals(calls[0].url, "https://sandbox-api.saspay.me/api/v1/checkout-sessions/sess-1/status/");
  }
  assertEquals(wholeFcfa("10000.50"), null);
  assertEquals(wholeFcfa("abc"), null);
});

Deno.test("payment: a notification counts only with a valid signature from the last five minutes", async () => {
  const adapter = createPaymentService("saspay", env("sk_test_abc"))!;
  const body = JSON.stringify({
    event: "transaction.success",
    data: { amount: "10000.00", status: "SUCCESS" },
  });
  const now = 1_800_000_000;
  const headers = async (timestamp: number, payload = body, secret = SECRET) =>
    new Headers({
      "X-Webhook-Timestamp": String(timestamp),
      "X-Webhook-Signature": await sign(String(timestamp), payload, secret),
    });

  const ok = await adapter.verifyWebhook(body, await headers(now - 60), now);
  assertEquals(ok, { verified: true, event: "transaction.success", amountFcfa: 10000 });
  assertEquals(
    (await adapter.verifyWebhook(body.replace("10000", "100"), await headers(now), now)).reason,
    "bad_signature",
  );
  assertEquals(
    (await adapter.verifyWebhook(body, await headers(now, body, "another-secret-value"), now)).reason,
    "bad_signature",
  );
  assertEquals((await adapter.verifyWebhook(body, await headers(now - 301), now)).reason, "stale_timestamp");
  assertEquals((await adapter.verifyWebhook(body, new Headers(), now)).reason, "missing_signature");
  assertFalse(createPaymentService("saspay", { get: () => undefined })!.configured());
  assertEquals(createPaymentService("unknown", env("sk_test_abc")), null);
});

// --- Opening a payment

function storedPayment(overrides: Partial<StoredPayment> = {}): StoredPayment {
  return {
    id: "pay-1",
    status: "pending",
    amount_fcfa: 10000,
    currency: "XOF",
    label: "Accès à Monibook",
    checkout_url: null,
    ...overrides,
  };
}

function paymentsHarness(
  options: {
    adapter?: PaymentAdapter | null;
    existing?: StoredPayment;
    reject?: string;
    checkoutFails?: boolean;
  } = {},
) {
  const log: string[] = [];
  const adapter: PaymentAdapter = options.adapter === null ? null! : options.adapter ?? {
    configured: () => true,
    createCheckout: (request) => {
      log.push(`checkout:${request.paymentId}:${request.amountFcfa}`);
      return options.checkoutFails
        ? Promise.reject(new Error("down"))
        : Promise.resolve({ sessionId: "sess-1", checkoutUrl: "https://pay.saspay.me/checkout/abc" });
    },
    getSession: () => Promise.reject(new Error("not used")),
    verifyWebhook: () => Promise.reject(new Error("not used")),
  };
  const handler = createPaymentsHandler({
    authenticate: (req) =>
      Promise.resolve(req.headers.get("Authorization") === "Bearer ok" ? "user-1" : null),
    payment: () => Promise.resolve(options.adapter === null ? null : { provider: "saspay", adapter }),
    startPayment(userId, offer, key) {
      log.push(`start:${userId}:${offer}:${key}`);
      if (options.reject) return Promise.reject(new PaymentRejected(options.reject));
      return Promise.resolve(
        options.existing
          ? { payment: options.existing, created: false }
          : { payment: storedPayment(), created: true },
      );
    },
    attachSession: (id, session, url) => {
      log.push(`attach:${id}:${session}:${url}`);
      return Promise.resolve();
    },
    failPayment: (id, reason) => {
      log.push(`fail:${id}:${reason}`);
      return Promise.resolve();
    },
    customer: () => Promise.resolve({ email: "awa@example.test", name: "Awa" }),
    returnUrl: (id) => `https://monibook.test/paiement/retour?paiement=${id}`,
  });
  const post = (body: unknown, token = "ok") =>
    handler(
      new Request("http://x/payments", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      }),
    );
  return { log, post };
}

const KEY = "3f2b8c1e-8f6d-4c1a-9b1e-2d3c4b5a6f70";

Deno.test("payments: the caller comes from the token, the body is checked", async () => {
  const h = paymentsHarness();
  assertEquals(
    (await h.post({ action: "checkout", offer: "access", idempotency_key: KEY }, "bad")).status,
    401,
  );
  assertEquals(
    (await h.post({ action: "checkout", offer: "access", idempotency_key: "not-a-uuid" })).status,
    400,
  );
  assertEquals(
    (await h.post({ action: "checkout", offer: "access", idempotency_key: KEY, user_id: "someone" })).status,
    400,
  );
  assertEquals(h.log.length, 0);
});

Deno.test("payments: without a configured provider nothing can be bought", async () => {
  const h = paymentsHarness({ adapter: null });
  assertEquals(await (await h.post({ action: "status" })).json(), { available: false });
  assertEquals((await h.post({ action: "checkout", offer: "access", idempotency_key: KEY })).status, 503);
  assertEquals(h.log.length, 0);
});

Deno.test("payments: the payment exists before the provider is called, the session is attached to it", async () => {
  const h = paymentsHarness();
  const response = await h.post({ action: "checkout", offer: "access", idempotency_key: KEY });
  assertEquals(response.status, 201);
  assertEquals(await response.json(), {
    payment_id: "pay-1",
    checkout_url: "https://pay.saspay.me/checkout/abc",
  });
  assertEquals(h.log, [
    `start:user-1:access:${KEY}`,
    "checkout:pay-1:10000",
    "attach:pay-1:sess-1:https://pay.saspay.me/checkout/abc",
  ]);
});

Deno.test("payments: the same key never opens a second checkout", async () => {
  const reused = paymentsHarness({
    existing: storedPayment({ checkout_url: "https://pay.saspay.me/checkout/abc" }),
  });
  const response = await reused.post({ action: "checkout", offer: "access", idempotency_key: KEY });
  assertEquals(await response.json(), {
    payment_id: "pay-1",
    checkout_url: "https://pay.saspay.me/checkout/abc",
  });
  assertFalse(reused.log.some((l) => l.startsWith("checkout")));
  const opening = paymentsHarness({ existing: storedPayment() });
  assertEquals(
    (await opening.post({ action: "checkout", offer: "access", idempotency_key: KEY })).status,
    409,
  );
  const paid = paymentsHarness({ existing: storedPayment({ status: "paid" }) });
  assertEquals(
    await (await paid.post({ action: "checkout", offer: "access", idempotency_key: KEY })).json(),
    { payment_id: "pay-1", status: "paid" },
  );
});

Deno.test("payments: refusals are explained, a failed checkout closes the payment", async () => {
  const pack = paymentsHarness({ reject: "access_required" });
  const refused = await pack.post({ action: "checkout", offer: "pack:starter", idempotency_key: KEY });
  assertEquals(refused.status, 403);
  assertStringIncludes((await refused.json()).error.message, "Activez d'abord votre accès");
  const down = paymentsHarness({ checkoutFails: true });
  assertEquals((await down.post({ action: "checkout", offer: "access", idempotency_key: KEY })).status, 502);
  assert(down.log.includes("fail:pay-1:checkout_failed"));
});

// --- Webhook

function webhookHarness(
  options: { verified?: boolean; event?: string; sessions?: Record<string, string>; providerDown?: boolean } =
    {},
) {
  const log: string[] = [];
  const pending: PendingPayment[] = [
    { id: "pay-1", provider_session: "sess-1", amount_fcfa: 10000 },
    { id: "pay-2", provider_session: "sess-2", amount_fcfa: 5000 },
  ];
  const adapter: PaymentAdapter = {
    configured: () => true,
    createCheckout: () => Promise.reject(new Error("not used")),
    getSession(sessionId) {
      log.push(`check:${sessionId}`);
      if (options.providerDown) return Promise.reject(new Error("down"));
      const state = (options.sessions?.[sessionId] ?? "pending") as "paid" | "pending" | "expired";
      return Promise.resolve({
        state,
        amountFcfa: sessionId === "sess-1" ? 10000 : 5000,
        currency: "XOF",
        transaction: `TXN-${sessionId}`,
      });
    },
    verifyWebhook: () =>
      Promise.resolve(
        options.verified === false
          ? { verified: false, reason: "bad_signature" }
          : { verified: true, event: options.event ?? "transaction.success", amountFcfa: 10000 },
      ),
  };
  const handler = createWebhookHandler({
    payment: () => Promise.resolve({ provider: "saspay", adapter }),
    pending: (_provider, amount) =>
      Promise.resolve(amount === null ? pending : pending.filter((p) => p.amount_fcfa === amount)),
    confirm: (id, amount, currency, transaction) => {
      log.push(`confirm:${id}:${amount}:${currency}:${transaction}`);
      return Promise.resolve("paid");
    },
    close: (id, reason) => {
      log.push(`close:${id}:${reason}`);
      return Promise.resolve();
    },
    log: (_provider, event, verified, outcome) => {
      log.push(`event:${event}:${verified}:${outcome}`);
      return Promise.resolve();
    },
    nowSeconds: () => 1_800_000_000,
  });
  const post = () =>
    handler(
      new Request("http://x/payment-webhook", { method: "POST", body: '{"event":"transaction.success"}' }),
    );
  return { log, post };
}

Deno.test("webhook: an unverified notification credits nothing", async () => {
  const h = webhookHarness({ verified: false, sessions: { "sess-1": "paid" } });
  assertEquals((await h.post()).status, 401);
  assertFalse(h.log.some((l) => l.startsWith("confirm") || l.startsWith("check")));
  assertEquals(h.log, ["event:null:false:bad_signature"]);
});

Deno.test("webhook: a verified notification credits only what the provider's API says is paid", async () => {
  const h = webhookHarness({ sessions: { "sess-1": "paid" } });
  assertEquals((await h.post()).status, 200);
  assertEquals(h.log, [
    "check:sess-1",
    "confirm:pay-1:10000:XOF:TXN-sess-1",
    "event:transaction.success:true:paid:1 closed:0 waiting:0",
  ]);
});

Deno.test("webhook: when nothing matches the amount, every recent pending payment is checked", async () => {
  const h = webhookHarness({ sessions: { "sess-1": "pending", "sess-2": "expired" } });
  await h.post();
  assert(h.log.includes("check:sess-1"));
  const second = webhookHarness({ sessions: { "sess-2": "paid" } });
  await second.post();
  assertEquals(
    second.log.filter((l) => l.startsWith("check")),
    ["check:sess-1"],
    "the amount match is checked first",
  );
});

Deno.test("webhook: a provider outage asks for a new delivery; other events are only logged", async () => {
  const down = webhookHarness({ providerDown: true });
  assertEquals((await down.post()).status, 502);
  const test = webhookHarness({ event: "webhook.test", sessions: { "sess-1": "paid" } });
  assertEquals((await test.post()).status, 200);
  assertEquals(test.log, ["event:webhook.test:true:ignored"]);
});

// --- E-mails

function emailHarness(
  options: { adapter?: EmailAdapter | null; emails?: OutboxEmail[]; failing?: boolean } = {},
) {
  const log: string[] = [];
  const adapter: EmailAdapter = options.adapter ?? {
    configured: () => true,
    send: (message) => {
      log.push(`send:${message.to}:${message.subject}:${message.idempotencyKey}`);
      return options.failing ? Promise.reject(new Error("e-mail provider 500")) : Promise.resolve();
    },
  };
  const handler = createEmailSendHandler({
    verifySecret: (s) => Promise.resolve(s === "runner"),
    email: () => Promise.resolve(options.adapter === null ? null : adapter),
    claim: () => {
      log.push("claim");
      return Promise.resolve(options.emails ?? []);
    },
    finish: (id, sent, error) => {
      log.push(`finish:${id}:${sent}${error ? `:${error}` : ""}`);
      return Promise.resolve();
    },
  });
  const post = (secret = "runner") =>
    handler(
      new Request("http://x/email-send", {
        method: "POST",
        headers: { "x-job-runner-secret": secret },
        body: "{}",
      }),
    );
  return { log, post };
}

const RECEIPT: OutboxEmail = {
  id: 7,
  to_email: "awa@example.test",
  template: "payment_confirmed",
  data: {
    label: "Accès à Monibook",
    amount_fcfa: 10000,
    currency: "XOF",
    credits: 30,
    payment_id: "pay-1",
    paid_at: "2026-12-01T10:00:00Z",
  },
};

Deno.test("e-mails: only the database wakes the sender; unconfigured, e-mails keep waiting", async () => {
  assertEquals((await emailHarness().post("bad")).status, 401);
  const idle = emailHarness({ adapter: null, emails: [RECEIPT] });
  assertEquals(await (await idle.post()).json(), { sent: 0, waiting: true });
  assertEquals(idle.log, []);
});

Deno.test("e-mails: each one is sent once with its key, failures are retried later", async () => {
  const h = emailHarness({
    emails: [RECEIPT, { id: 8, to_email: "x@example.test", template: "nope", data: {} }],
  });
  assertEquals(await (await h.post()).json(), { sent: 1 });
  assertEquals(h.log, [
    "claim",
    "send:awa@example.test:Paiement confirmé:outbox-7",
    "finish:7:true",
    "finish:8:false:unknown template or data: nope",
  ]);
  const failing = emailHarness({ emails: [RECEIPT], failing: true });
  await failing.post();
  assertEquals(failing.log.at(-1), "finish:7:false:e-mail provider 500");
});

Deno.test("e-mails: the receipt is in French, with the price in FCFA, and the provider gets an idempotency key", async () => {
  const receipt = renderEmail("payment_confirmed", RECEIPT.data)!;
  assertStringIncludes(receipt.text, "10 000 FCFA");
  assertStringIncludes(receipt.text, "30 crédits ont été ajoutés");
  assertStringIncludes(receipt.html, "Voir mes crédits");
  assertEquals(renderEmail("payment_confirmed", { label: "x" }), null);
  assertMatch(
    renderEmail("ticket_answered", { subject: "<b>Mon paiement</b>", ticket_id: "t1" })!.html,
    /&lt;b&gt;Mon paiement/,
  );

  const { calls, fetcher } = recordingFetch([() => jsonResponse({ id: "e1" })]);
  const resend = createResendAdapter({
    get: (n) => ({ RESEND_API_KEY: "re_0123456789", EMAIL_FROM: "Monibook <bonjour@monibook.test>" })[n],
  }, fetcher);
  assert(resend.configured());
  await resend.send({
    to: "awa@example.test",
    subject: "S",
    html: "<p>h</p>",
    text: "t",
    idempotencyKey: "outbox-7",
  });
  assertEquals(calls[0].headers.get("idempotency-key"), "outbox-7");
  assertEquals((calls[0].body as { to: string[] }).to, ["awa@example.test"]);
});

// --- The back-office offers exactly the adapters the code has

Deno.test("providers: the back-office catalogue matches the adapters in the code", () => {
  // The catalogue in force is the one defined by the latest migration that replaces it.
  const folder = new URL("../../migrations/", import.meta.url);
  const files = [...Deno.readDirSync(folder)].map((f) => f.name).filter((n) => n.endsWith(".sql")).sort();
  const definitions = files
    .map((name) => Deno.readTextFileSync(new URL(name, folder)))
    .filter((sql) => sql.includes("function private.provider_catalog()"));
  const migration = definitions.at(-1)!;
  const catalog = JSON.parse(migration.match(/select '(\{[^']*\})'::jsonb;/)![1]);
  assertEquals(catalog, {
    text: TEXT_ADAPTERS,
    image: IMAGE_ADAPTERS,
    video: VIDEO_ADAPTERS,
    voice: VOICE_ADAPTERS,
    ads: ADS_ADAPTERS,
    payment: PAYMENT_ADAPTERS,
    email: EMAIL_ADAPTERS,
  });
  assertFalse(PAYMENT_ADAPTERS.includes("simulation"), "no simulated payment provider exists");
});
