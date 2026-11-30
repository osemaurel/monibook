import { createServices } from "../_shared/services/index.ts";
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
    const services = createServices(await readProviderSettings(admin));
    const [voices, avatars] = await Promise.all([
      catalogPart(services.voice.simulated, () => services.voice.voices()),
      catalogPart(services.video.avatarSimulated, () => services.video.avatars()),
    ]);
    return { voices, avatars };
  },
}));
