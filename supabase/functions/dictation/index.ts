import { createTextService } from "../_shared/services/text/index.ts";
import { readProviderSettings } from "../_shared/settings.ts";
import { authenticatedUserId, createAdminClient } from "../_shared/supabase.ts";
import { createDictationHandler, type DictationClaim } from "./handler.ts";

const admin = createAdminClient();

async function textService() {
  const providers = await readProviderSettings(admin);
  return createTextService(providers.text);
}

Deno.serve(createDictationHandler({
  authenticate: (req) => authenticatedUserId(req, admin),
  async available() {
    return (await textService()).canTranscribe();
  },
  async claim(userId) {
    const { data, error } = await admin.rpc("claim_dictation", { p_user_id: userId });
    if (error) throw new Error(`claim_dictation: ${error.message}`);
    return data as DictationClaim;
  },
  async transcribe(audio, mimeType, language) {
    const result = await (await textService()).transcribe({ audio, mimeType, language });
    return result.text;
  },
}));
