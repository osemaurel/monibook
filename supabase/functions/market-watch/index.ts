import { fetchCreative } from "../_shared/market/ads.ts";
import { createSupabaseMarketStore } from "../_shared/market/store.ts";
import { runMarketWatch } from "../_shared/market/watch.ts";
import { verifyRunnerSecret } from "../_shared/runner-secret.ts";
import { createAdsService } from "../_shared/services/ads/index.ts";
import { createTextService } from "../_shared/services/text/index.ts";
import { readProviderSettings } from "../_shared/settings.ts";
import { createAdminClient } from "../_shared/supabase.ts";
import { createMarketWatchHandler, LEASE_SECONDS } from "./handler.ts";

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

const admin = createAdminClient();
const store = createSupabaseMarketStore(admin);
const log = (message: string, details?: Record<string, unknown>) =>
  console.log(JSON.stringify({ message, ...details }));

Deno.serve(createMarketWatchHandler({
  verifySecret: (secret) => verifyRunnerSecret(admin, secret),
  claim: () => store.claim(LEASE_SECONDS),
  async run() {
    const providers = await readProviderSettings(admin);
    return await runMarketWatch({
      store,
      ads: createAdsService(providers.ads),
      // Sorts the collected ads (digital product or SaaS, niche, kind, price).
      text: createTextService(providers.text),
      fetchCreative,
      now: () => Date.now(),
      log,
    });
  },
  release: (allDone) => store.release(allDone),
  kick: () => store.kick(),
  waitUntil: (work) => EdgeRuntime.waitUntil(work),
  log,
}));
