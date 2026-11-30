import { createSupabaseFileStore } from "../_shared/ebook/store.ts";
import { MEDIA_JOB_KINDS } from "../_shared/jobs/kinds/videos/index.ts";
import { runJob } from "../_shared/jobs/runner.ts";
import { claimJobs, createSupabaseJobStore, kickRunner, recoverStaleJobs } from "../_shared/jobs/store.ts";
import type { DataAccess } from "../_shared/jobs/types.ts";
import { createSupabaseProjectStore } from "../_shared/projects/store.ts";
import { verifyRunnerSecret } from "../_shared/runner-secret.ts";
import type { Services } from "../_shared/services/index.ts";
import { createTextService } from "../_shared/services/text/index.ts";
import { createVideoService } from "../_shared/services/video/index.ts";
import { createMotionRenderer } from "../_shared/services/video/motion.ts";
import { createVoiceService } from "../_shared/services/voice/index.ts";
import { readProviderSettings } from "../_shared/settings.ts";
import { createAdminClient } from "../_shared/supabase.ts";
import { readMotionRendererConfig } from "../_shared/videos/renderer-config.ts";
import { createSupabaseVideoStore } from "../_shared/videos/store.ts";
import { createJobRunHandler } from "../job-run/handler.ts";

// Worker of the video module: same cycle as job-run, for the kinds routed to it (MEDIA_JOB_KINDS).

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

/** What the video executors never use: any access is a bug, reported loudly. */
function unused<T extends object>(name: string): T {
  return new Proxy({} as T, {
    get(_, property) {
      throw new Error(`${name}.${String(property)} is not available to media-run`);
    },
  });
}

const admin = createAdminClient();
const store = createSupabaseJobStore(admin);
const motion = createMotionRenderer(() => readMotionRendererConfig(admin));
const data: DataAccess = {
  files: createSupabaseFileStore(admin),
  projects: createSupabaseProjectStore(admin),
  videos: createSupabaseVideoStore(admin),
  ebooks: unused("ebooks"),
  market: unused("market"),
  fetchCreative: () => Promise.reject(new Error("fetchCreative is not available to media-run")),
};

Deno.serve(createJobRunHandler({
  verifySecret: (secret) => verifyRunnerSecret(admin, secret),
  recoverStaleJobs: () => recoverStaleJobs(admin),
  claimJobs: (limit) => claimJobs(admin, limit, "media-run"),
  async runJob(job) {
    const providers = await readProviderSettings(admin);
    const services: Services = {
      text: createTextService(providers.text),
      voice: createVoiceService(providers.voice),
      video: createVideoService(providers.video, motion),
      image: unused("image"),
      ads: unused("ads"),
    };
    return await runJob(job, {
      store,
      services,
      data,
      kinds: MEDIA_JOB_KINDS,
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      now: () => Date.now(),
      log: (message, details) => console.log(JSON.stringify({ message, worker: "media-run", ...details })),
    });
  },
  kick: () => kickRunner(admin),
  waitUntil: (work) => EdgeRuntime.waitUntil(work),
}));
