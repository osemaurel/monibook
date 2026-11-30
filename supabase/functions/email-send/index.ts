import { z } from "../_shared/deps.ts";
import { verifyRunnerSecret } from "../_shared/runner-secret.ts";
import { createEmailService } from "../_shared/services/email/index.ts";
import { readSetting } from "../_shared/settings.ts";
import { createAdminClient } from "../_shared/supabase.ts";
import { createEmailSendHandler, type OutboxEmail } from "./handler.ts";

const admin = createAdminClient();
const Channels = z.object({ email: z.string().optional() }).catchall(z.string());

Deno.serve(createEmailSendHandler({
  verifySecret: (secret) => verifyRunnerSecret(admin, secret),
  async email() {
    const channels = await readSetting(admin, "channels", Channels);
    return createEmailService(channels.email);
  },
  async claim(limit) {
    const { data, error } = await admin.rpc("claim_emails", { p_limit: limit });
    if (error) throw new Error(error.message);
    return (data ?? []) as OutboxEmail[];
  },
  async finish(id, sent, message) {
    await admin.rpc("finish_email", { p_id: id, p_sent: sent, p_error: message ?? null });
  },
}));
