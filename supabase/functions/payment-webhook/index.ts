import { z } from "../_shared/deps.ts";
import { createPaymentService } from "../_shared/services/payment/index.ts";
import { readSetting } from "../_shared/settings.ts";
import { createAdminClient } from "../_shared/supabase.ts";
import { createWebhookHandler } from "./handler.ts";

const admin = createAdminClient();
const Channels = z.object({ payment: z.string().optional() }).catchall(z.string());

Deno.serve(createWebhookHandler({
  async payment() {
    const channels = await readSetting(admin, "channels", Channels);
    const adapter = createPaymentService(channels.payment);
    return adapter && channels.payment ? { provider: channels.payment, adapter } : null;
  },
  async pending(provider, amountFcfa) {
    let query = admin
      .from("payments")
      .select("id, provider_session, amount_fcfa")
      .eq("provider", provider)
      .eq("status", "pending")
      .not("provider_session", "is", null)
      .gte("created_at", new Date(Date.now() - 48 * 3600_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(20);
    if (amountFcfa !== null) query = query.eq("amount_fcfa", amountFcfa);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data ?? [];
  },
  async confirm(paymentId, amountFcfa, currency, transaction) {
    const { data, error } = await admin.rpc("confirm_payment", {
      p_payment_id: paymentId,
      p_amount_fcfa: amountFcfa,
      p_currency: currency,
      p_transaction: transaction,
    });
    if (error) throw new Error(error.message);
    return (data as { status: string }).status;
  },
  async close(paymentId, reason) {
    const { error } = await admin.rpc("close_payment", {
      p_payment_id: paymentId,
      p_status: "cancelled",
      p_reason: reason,
    });
    if (error) throw new Error(error.message);
  },
  async log(provider, event, verified, outcome) {
    await admin.from("payment_events").insert({ provider, event, verified, outcome: outcome.slice(0, 300) });
  },
  nowSeconds: () => Math.floor(Date.now() / 1000),
}));
