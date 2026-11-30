import { z } from "../_shared/deps.ts";
import { createPaymentService } from "../_shared/services/payment/index.ts";
import { readSetting } from "../_shared/settings.ts";
import { authenticatedUserId, createAdminClient, sqlErrorCode } from "../_shared/supabase.ts";
import { createPaymentsHandler, PaymentRejected, type StoredPayment } from "./handler.ts";

const admin = createAdminClient();
const SITE_URL = (Deno.env.get("PUBLIC_SITE_URL") ?? "https://monibook.vercel.app").replace(/\/$/, "");
const Channels = z.object({ payment: z.string().optional(), email: z.string().optional() }).catchall(
  z.string(),
);

Deno.serve(createPaymentsHandler({
  authenticate: (req) => authenticatedUserId(req, admin),
  async payment() {
    const channels = await readSetting(admin, "channels", Channels);
    const adapter = createPaymentService(channels.payment);
    return adapter && channels.payment ? { provider: channels.payment, adapter } : null;
  },
  async startPayment(userId, offer, key, provider) {
    const { data, error } = await admin.rpc("start_payment", {
      p_user_id: userId,
      p_offer: offer,
      p_idempotency_key: key,
      p_provider: provider,
    });
    if (error) {
      const code = sqlErrorCode(error);
      throw code ? new PaymentRejected(code) : new Error(error.message);
    }
    const row = (data as { payment: StoredPayment; created: boolean }[])[0];
    return { payment: row.payment, created: row.created };
  },
  async attachSession(paymentId, sessionId, checkoutUrl) {
    const { error } = await admin.rpc("attach_payment_session", {
      p_payment_id: paymentId,
      p_session: sessionId,
      p_checkout_url: checkoutUrl,
    });
    if (error) throw new Error(error.message);
  },
  async failPayment(paymentId, reason) {
    await admin.rpc("close_payment", { p_payment_id: paymentId, p_status: "failed", p_reason: reason });
  },
  async customer(userId) {
    const { data } = await admin.auth.admin.getUserById(userId);
    const email = data.user?.email;
    if (!email) return null;
    const { data: profile } = await admin.from("profiles").select("display_name").eq("id", userId)
      .maybeSingle();
    return { email, name: profile?.display_name || email.split("@")[0] };
  },
  returnUrl: (paymentId) => `${SITE_URL}/paiement/retour?paiement=${paymentId}`,
}));
