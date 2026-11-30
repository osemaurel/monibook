import { z } from "../_shared/deps.ts";
import { corsHeaders, errorResponse, json, readJson } from "../_shared/http.ts";
import type { PaymentAdapter } from "../_shared/services/payment/index.ts";

// Opens a payment: the price is read on the server, the payment row exists before the provider is
// called, and the same idempotency key always leads to the same payment. Nothing is credited here.

const Body = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("status") }),
  z.strictObject({
    action: z.literal("checkout"),
    offer: z.string().regex(/^(access|pack:[a-z0-9-]{1,30})$/),
    idempotency_key: z.uuid(),
  }),
]);

export interface StoredPayment {
  id: string;
  status: "pending" | "paid" | "failed" | "cancelled";
  amount_fcfa: number;
  currency: "XOF" | "XAF";
  label: string;
  checkout_url: string | null;
}

export class PaymentRejected extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export interface PaymentsDeps {
  /** User id from the verified bearer token, or null. Never from the body. */
  authenticate(req: Request): Promise<string | null>;
  /** The active payment provider and its adapter, null when none is configured. */
  payment(): Promise<{ provider: string; adapter: PaymentAdapter } | null>;
  startPayment(
    userId: string,
    offer: string,
    key: string,
    provider: string,
  ): Promise<{ payment: StoredPayment; created: boolean }>;
  attachSession(paymentId: string, sessionId: string, checkoutUrl: string): Promise<void>;
  failPayment(paymentId: string, reason: string): Promise<void>;
  customer(userId: string): Promise<{ email: string; name: string } | null>;
  returnUrl(paymentId: string): string;
}

const REJECTIONS: Record<string, [number, string]> = {
  already_has_access: [409, "Votre accès est déjà actif."],
  access_required: [403, "Activez d'abord votre accès à Monibook."],
  access_denied: [403, "Votre compte ne peut pas effectuer de paiement. Contactez le support."],
  offer_unavailable: [404, "Cette offre n'est plus disponible."],
  idempotency_conflict: [409, "Cette demande de paiement a déjà été utilisée pour une autre offre."],
  profile_not_found: [403, "Votre compte n'a pas accès à Monibook."],
};

export function createPaymentsHandler(deps: PaymentsDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed", "Méthode non autorisée.");
    const userId = await deps.authenticate(req);
    if (!userId) {
      return errorResponse(401, "unauthorized", "Votre session a expiré. Veuillez vous reconnecter.");
    }
    const body = Body.safeParse(await readJson(req));
    if (!body.success) return errorResponse(400, "invalid_request", "La demande envoyée est invalide.");

    const payment = await deps.payment();
    const available = payment !== null && payment.adapter.configured();
    if (body.data.action === "status") return json({ available });
    if (!available) {
      return errorResponse(503, "payment_unavailable", "Le paiement en ligne n'est pas encore disponible.");
    }

    let started: { payment: StoredPayment; created: boolean };
    try {
      started = await deps.startPayment(
        userId,
        body.data.offer,
        body.data.idempotency_key,
        payment!.provider,
      );
    } catch (error) {
      if (error instanceof PaymentRejected && REJECTIONS[error.code]) {
        const [status, message] = REJECTIONS[error.code];
        return errorResponse(status, error.code, message);
      }
      console.error("payments: start failed", error);
      return errorResponse(500, "internal_error", "Une erreur est survenue. Veuillez réessayer.");
    }

    const { payment: row, created } = started;
    if (!created) {
      if (row.status === "paid") return json({ payment_id: row.id, status: "paid" });
      if (row.checkout_url && row.status === "pending") {
        return json({ payment_id: row.id, checkout_url: row.checkout_url });
      }
      if (row.status === "pending") {
        return errorResponse(
          409,
          "payment_in_progress",
          "Votre paiement est en cours d'ouverture. Réessayez dans un instant.",
        );
      }
      return errorResponse(409, "payment_closed", "Ce paiement est clos. Relancez l'achat.");
    }

    try {
      const customer = await deps.customer(userId);
      if (!customer) throw new Error("customer without e-mail");
      const session = await payment!.adapter.createCheckout({
        paymentId: row.id,
        amountFcfa: row.amount_fcfa,
        currency: row.currency,
        description: `Monibook · ${row.label}`,
        customer,
        returnUrl: deps.returnUrl(row.id),
      });
      await deps.attachSession(row.id, session.sessionId, session.checkoutUrl);
      return json({ payment_id: row.id, checkout_url: session.checkoutUrl }, 201);
    } catch (error) {
      console.error("payments: checkout failed", error);
      await deps.failPayment(row.id, "checkout_failed").catch(() => {});
      return errorResponse(
        502,
        "checkout_failed",
        "Le paiement n'a pas pu être ouvert. Réessayez dans un instant.",
      );
    }
  };
}
