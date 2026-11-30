import { createVideoService } from "../_shared/services/video/index.ts";
import { createVoiceService } from "../_shared/services/voice/index.ts";
import { readProviderSettings } from "../_shared/settings.ts";
import { authenticatedUserId, createAdminClient } from "../_shared/supabase.ts";
import { catalogPart, createMediaCatalogHandler } from "./handler.ts";

const admin = createAdminClient();

Deno.serve(createMediaCatalogHandler({
  authenticate: (req) => authenticatedUserId(req, admin),
  async hasAccess(userId) {
    const { data, error } = await admin.from("profiles").select("has_access").eq("id", userId).maybeSingle();
    if (error) throw new Error(`read profile: ${error.message}`);
    return data?.has_access === true;
  },
  async catalog() {
    const providers = await readProviderSettings(admin);
    const voice = createVoiceService(providers.voice);
    const video = createVideoService(providers.video);
    const [voices, avatars] = await Promise.all([
      catalogPart(voice.simulated, () => voice.voices()),
      catalogPart(video.avatarSimulated, () => video.avatars()),
    ]);
    return { voices, avatars };
  },
}));
