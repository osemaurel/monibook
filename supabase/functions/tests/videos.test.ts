import {
  assert,
  assertEquals,
  assertFalse,
  assertMatch,
  assertRejects,
  assertStringIncludes,
} from "@std/assert";
import { linksStayOn, RenderSpec } from "../../../render/spec.ts";
import { JOB_INPUTS } from "../_shared/jobs/inputs.ts";
import { VideoScript } from "../_shared/jobs/inputs-videos.ts";
import { imageForScene, pickImages } from "../_shared/jobs/kinds/videos/motion.ts";
import { MEDIA_JOB_KINDS } from "../_shared/jobs/kinds/videos/index.ts";
import { runJob } from "../_shared/jobs/runner.ts";
import type { ClaimedJob } from "../_shared/jobs/types.ts";
import { createServices, ServiceError, type Services } from "../_shared/services/index.ts";
import { createVideoService, type VideoService } from "../_shared/services/video/index.ts";
import {
  createMotionRenderer,
  motionConfigFromEnv,
  type MotionRenderer,
} from "../_shared/services/video/motion.ts";
import { sceneDurations } from "../_shared/videos/config.ts";
import type { MotionSpec } from "../_shared/videos/motion-spec.ts";
import { createMediaCatalogHandler } from "../media-catalog/handler.ts";
import {
  dataAccess,
  fakeJobStore,
  memoryEbookStore,
  memoryFiles,
  memoryProjects,
  memoryVideos,
  PROJECT,
  sampleEbook,
  sampleProject,
  USER,
} from "./fakes.ts";

const PROVIDERS = {
  text: "simulation",
  image: "simulation",
  video: "simulation",
  voice: "simulation",
} as const;
const FOLDER_PREFIX = `${USER}/${PROJECT}/videos/`;

const SCRIPT = {
  title: "Cuisine rapide",
  scenes: [
    {
      on_screen: "Vous mangez dehors faute de temps ?",
      voiceover: "Vous mangez dehors tous les soirs faute de temps ?",
    },
    {
      on_screen: "30 recettes en 20 minutes",
      voiceover: "Ce guide vous donne trente recettes prêtes en vingt minutes.",
    },
    {
      on_screen: "Une liste de courses par semaine",
      voiceover: "Et une liste de courses par semaine pour moins gaspiller.",
    },
    {
      on_screen: "Recevez le guide maintenant",
      voiceover: "Recevez le guide maintenant, satisfait ou remboursé.",
    },
  ],
};

const MOTION_INPUT = {
  format: "9:16",
  style: "impact",
  music: "upbeat",
  voice: { kind: "stock", id: "fr-awa" },
  use_visuals: true,
  script: SCRIPT,
};

const AVATAR_INPUT = {
  format: "9:16",
  avatar: { kind: "stock", id: "aminata-bureau" },
  voice: { kind: "stock", id: "fr-awa" },
  script: SCRIPT,
};

function job(kind: string, input: unknown, attempts = 1, id = crypto.randomUUID()): ClaimedJob {
  return { id, user_id: USER, project_id: PROJECT, kind, input, attempts };
}

/** A renderer that keeps what it is sent and answers like the real one (accepted, render later). */
function recordingRenderer(
  answer: "accepted" | "refused" = "accepted",
): MotionRenderer & { specs: MotionSpec[] } {
  const specs: MotionSpec[] = [];
  return {
    specs,
    render(spec) {
      specs.push(structuredClone(spec));
      if (answer === "refused") return Promise.reject(new ServiceError("invalid_request", false, "refused"));
      return Promise.resolve({ state: "accepted" });
    },
  };
}

function servicesWith(
  overrides: { motion?: MotionRenderer; video?: Partial<VideoService>; voice?: Partial<Services["voice"]> },
) {
  const services = createServices(PROVIDERS);
  const video = {
    ...createVideoService(
      "simulation",
      overrides.motion ?? createMotionRenderer(() => Promise.resolve(null)),
    ),
    ...overrides.video,
  };
  return { ...services, video, voice: { ...services.voice, ...overrides.voice } } as Services;
}

/** Runs a job like the worker does, keeping the store (and its pending asset) between invocations. */
function harness(
  options: {
    services?: Services;
    videos?: ReturnType<typeof memoryVideos>;
    files?: ReturnType<typeof memoryFiles>;
  } = {},
) {
  const store = fakeJobStore();
  const files = options.files ?? memoryFiles();
  const videos = options.videos ?? memoryVideos();
  let clock = 1_000_000;
  const data = dataAccess(
    memoryEbookStore(sampleEbook()),
    files,
    memoryProjects(sampleProject()),
    undefined,
    undefined,
    videos,
  );
  return {
    store,
    files,
    videos,
    advance(ms: number) {
      clock += ms;
    },
    run: (claimed: ClaimedJob) =>
      runJob(claimed, {
        store,
        services: options.services ?? createServices(PROVIDERS),
        data,
        kinds: MEDIA_JOB_KINDS,
        sleep: () => Promise.resolve(),
        now: () => clock,
        log: () => {},
      }),
  };
}

// --- Inputs and timing

Deno.test("videos: a script whose voice-overs would exceed about 80 seconds is refused at launch", () => {
  assert(VideoScript.safeParse(SCRIPT).success);
  const long = {
    title: "Trop long",
    scenes: Array.from({ length: 3 }, () => ({ on_screen: "Texte", voiceover: "x".repeat(450) })),
  };
  assertFalse(VideoScript.safeParse(long).success);
  assertFalse(JOB_INPUTS.video_motion.safeParse({ ...MOTION_INPUT, script: long }).success);
  assertFalse(
    JOB_INPUTS.video_motion.safeParse({
      ...MOTION_INPUT,
      script: { ...SCRIPT, scenes: SCRIPT.scenes.slice(0, 1) },
    }).success,
  );
});

Deno.test("videos: cloning a voice requires the creator's consent and a sample of this project", () => {
  const sample = `${USER}/${PROJECT}/videos/sources/echantillon.webm`;
  assert(JOB_INPUTS.voice_clone.safeParse({ name: "Ma voix", sample_path: sample, consent: true }).success);
  assertFalse(JOB_INPUTS.voice_clone.safeParse({ name: "Ma voix", sample_path: sample }).success);
  assertFalse(
    JOB_INPUTS.voice_clone.safeParse({ name: "Ma voix", sample_path: sample, consent: false }).success,
  );
  assertFalse(
    JOB_INPUTS.voice_clone.safeParse({ name: "Ma voix", sample_path: "../etc/passwd.wav", consent: true })
      .success,
  );
  assertFalse(
    JOB_INPUTS.avatar_create.safeParse({
      name: "Moi",
      photo_path: `${USER}/${PROJECT}/videos/sources/photo.gif`,
    }).success,
  );
});

Deno.test("videos: each scene lasts long enough to read its text and hear its voice", () => {
  const silent = sceneDurations(SCRIPT.scenes, null)!;
  assertEquals(silent.length, 4);
  assert(silent[0] >= 3000);
  assert(silent[3] >= 5000, "the call to action stays on screen");
  assert(silent.every((d) => d % 40 === 0), "whole frames");
  const voiced = sceneDurations(SCRIPT.scenes, [8000, 1000, 1000, 1000])!;
  assert(voiced[0] >= 8000 + 250 + 700);
  assertEquals(sceneDurations(SCRIPT.scenes, [50_000, 1000, 1000, 1000]), null);
});

Deno.test("videos: pictures of the right orientation come first, the hook and every other point get one", () => {
  const images = [
    { path: "a.png", mimeType: "image/png", format: "square" },
    { path: "b.png", mimeType: "image/png", format: "vertical" },
    { path: "c.png", mimeType: "image/png", format: null },
  ];
  assertEquals(pickImages(images, "9:16").map((i) => i.path), ["b.png", "a.png", "c.png"]);
  assertEquals(pickImages(images, "16:9").map((i) => i.path), ["a.png", "b.png", "c.png"]);
  const urls = ["u1", "u2", "u3"];
  assertEquals([0, 1, 2, 3, 4, 5].map((i) => imageForScene(i, 6, urls, "cover")), [
    "u1",
    null,
    "u2",
    null,
    "u3",
    null,
  ]);
  assertEquals(imageForScene(5, 6, urls, null), "u1", "without a cover the last scene keeps a picture");
  assertEquals(imageForScene(0, 4, [], null), null);
});

// --- Script

Deno.test("video script: refused until the ebook summary is validated, without cost", async () => {
  const h = harness({ videos: memoryVideos(null) });
  assertEquals(await h.run(job("video_script", {})), "failed");
  assertEquals(h.store.recorded.failed?.code, "summary_not_validated");
  assertFalse(h.store.recorded.failed?.retryable);
  assertEquals(h.videos.scripts.size, 0);
});

Deno.test("video script: written from the validated summary and saved as the project's script", async () => {
  const prompts: string[] = [];
  const services = createServices(PROVIDERS);
  const text = services.text;
  const h = harness({
    services: {
      ...services,
      text: {
        ...text,
        generateJson(request, schema) {
          prompts.push(`${request.instructions}\n${request.prompt}`);
          return text.generateJson(request, schema);
        },
      },
    },
  });
  const claimed = job("video_script", { length: "short" });
  assertEquals(await h.run(claimed), "completed");
  const saved = h.videos.scripts.get(PROJECT)!;
  assertEquals(saved.scenes.length, 4);
  assertEquals(saved.jobId, claimed.id);
  assertEquals(h.store.recorded.completed?.output.script_id, saved.id);
  assertStringIncludes(prompts[0], "Un guide pour cuisiner sain en 15 minutes.");
  assertStringIncludes(prompts[0], "vouvoyant");
  assertStringIncludes(prompts[0], "N'inventez aucun chiffre");

  // A new script replaces the previous one: still one per project.
  await h.run(job("video_script", {}));
  assertEquals(h.videos.scripts.size, 1);
  assertEquals(h.videos.scripts.get(PROJECT)!.scenes.length, 6);
});

// --- Motion design

Deno.test("motion video: the spec sent to the renderer follows its contract and only links our storage", async () => {
  const renderer = recordingRenderer();
  const videos = memoryVideos();
  videos.images = [{ path: `${USER}/${PROJECT}/visuals/j/1.png`, mimeType: "image/png", format: "vertical" }];
  const h = harness({ services: servicesWith({ motion: renderer }), videos });
  const claimed = job("video_motion", MOTION_INPUT);

  assertEquals(await h.run(claimed), "waiting");
  assertEquals(h.store.recorded.delays, [10]);
  const spec = renderer.specs[0];
  const parsed = RenderSpec.safeParse(spec);
  assert(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues));
  assert(linksStayOn(parsed.data, "https://storage.test"));
  assertEquals(spec.scenes.map((s) => s.kind), ["hook", "point", "point", "cta"]);
  assertEquals(
    spec.scenes[0].image,
    `https://storage.test/sign/${USER}/${PROJECT}/visuals/j/1.png?expires=3600`,
  );
  assertEquals(spec.offer.price, "1 500 FCFA");
  assertEquals(spec.offer.cta, "Je commande");
  assertMatch(spec.offer.cover!, /ebook\/covers\/cover-1\.svg/);
  assertEquals(spec.output.video, `https://storage.test/upload/${FOLDER_PREFIX}${claimed.id}/video.mp4`);
  assertEquals(spec.output.status, `https://storage.test/upload/${FOLDER_PREFIX}${claimed.id}/render-1.json`);
  // Each scene waits for its voice.
  spec.scenes.forEach((scene) => assert(scene.durationMs >= scene.voice!.durationMs + 250));
  // Voices are stored in the job's folder and recorded on the pending asset.
  const pending = h.store.recorded.pending!;
  assertEquals(pending.kind, "video");
  assertEquals((pending.content.voices as unknown[]).length, 4);
  assert(h.files.uploads.every((path) => path.startsWith(`${FOLDER_PREFIX}${claimed.id}/voice-`)));
});

Deno.test("motion video: survives the browser closing — the server waits for the render and completes the asset", async () => {
  const renderer = recordingRenderer();
  const h = harness({ services: servicesWith({ motion: renderer }) });
  const claimed = job("video_motion", { ...MOTION_INPUT, voice: null, format: "16:9" });
  const folder = `${FOLDER_PREFIX}${claimed.id}`;

  assertEquals(await h.run(claimed), "waiting");
  h.advance(20_000);
  assertEquals(await h.run(claimed), "waiting", "no status yet: check again later");
  assertEquals(renderer.specs.length, 1, "the render is not submitted twice");
  const [percent, step] = h.store.recorded.progress.at(-1)!;
  assertEquals(step, "Rendu de la vidéo");
  assert(percent > 30 && percent < 99);

  const status = { status: "done", durationMs: 17_000, bytes: 3_200_000, width: 1920, height: 1080 };
  h.files.files.set(`${folder}/render-1.json`, {
    data: new TextEncoder().encode(JSON.stringify(status)),
    mimeType: "application/json",
  });
  h.advance(10_000);
  assertEquals(await h.run(claimed), "completed");
  const [asset] = h.store.recorded.completed!.assets;
  assertEquals(asset.id, h.store.recorded.pending!.id, "the asset created at the start is the one completed");
  assertEquals(asset.storage_path, `${folder}/video.mp4`);
  assertEquals(asset.size_bytes, 3_200_000);
  assertEquals(asset.content, {
    poster_path: `${folder}/poster.jpg`,
    duration_ms: 17_000,
    width: 1920,
    height: 1080,
    simulated_video: false,
    simulated_voice: false,
  });
});

Deno.test("motion video: a render that reports a final failure fails the job; a lost render is retried", async () => {
  const h = harness({ services: servicesWith({ motion: recordingRenderer() }) });
  const claimed = job("video_motion", { ...MOTION_INPUT, voice: null });
  await h.run(claimed);
  const failed = { status: "failed", reason: "input_invalid" };
  h.files.files.set(`${FOLDER_PREFIX}${claimed.id}/render-1.json`, {
    data: new TextEncoder().encode(JSON.stringify(failed)),
    mimeType: "application/json",
  });
  assertEquals(await h.run(claimed), "failed");
  assertEquals(h.store.recorded.failed?.retryable, false);

  const lost = harness({ services: servicesWith({ motion: recordingRenderer() }) });
  const other = job("video_motion", { ...MOTION_INPUT, voice: null });
  await lost.run(other);
  lost.advance(11 * 60_000);
  assertEquals(await lost.run(other), "failed");
  assertEquals(lost.store.recorded.failed?.retryable, true);
  // The next attempt submits a new render, with its own status file.
  const renderer = recordingRenderer();
  const retry = harness({ services: servicesWith({ motion: renderer }) });
  retry.store.recorded.pending = { ...lost.store.recorded.pending! };
  assertEquals(await retry.run({ ...other, attempts: 2 }), "waiting");
  assertMatch(renderer.specs[0].output.status, /render-2\.json$/);
});

Deno.test("motion video: without a renderer configured, a demonstration video completes at once and is flagged", async () => {
  const h = harness();
  const claimed = job("video_motion", MOTION_INPUT);
  assertEquals(await h.run(claimed), "completed");
  const [asset] = h.store.recorded.completed!.assets;
  const folder = `${FOLDER_PREFIX}${claimed.id}`;
  assertEquals(asset.mime_type, "video/mp4");
  assertEquals((asset.content as Record<string, unknown>).simulated_video, true);
  assertEquals((asset.content as Record<string, unknown>).simulated_voice, true);
  const video = h.files.files.get(`${folder}/video.mp4`)!;
  assertEquals(new TextDecoder().decode(video.data.slice(4, 8)), "ftyp");
  assertEquals(
    (asset.content as Record<string, unknown>).poster_path,
    null,
    "the demonstration has no poster",
  );
});

Deno.test("motion video: a voice too long for the video is refused, without cost", async () => {
  const h = harness({
    services: servicesWith({
      motion: recordingRenderer(),
      voice: {
        synthesize: () =>
          Promise.resolve({ audio: { data: new Uint8Array(10), mimeType: "audio/wav" }, durationMs: 50_000 }),
      },
    }),
  });
  assertEquals(await h.run(job("video_motion", MOTION_INPUT)), "failed");
  assertEquals(h.store.recorded.failed?.code, "video_too_long");
  assertFalse(h.store.recorded.failed?.retryable);
});

Deno.test("motion video: a cloned voice must belong to the creator", async () => {
  const videos = memoryVideos();
  const theirs = crypto.randomUUID();
  videos.clones.set(theirs, { userId: crypto.randomUUID(), name: "Autre", ref: "ref-other" });
  const h = harness({ videos, services: servicesWith({ motion: recordingRenderer() }) });
  assertEquals(
    await h.run(job("video_motion", { ...MOTION_INPUT, voice: { kind: "clone", id: theirs } })),
    "failed",
  );
  assertEquals(h.store.recorded.failed?.code, "media_not_found");

  const mine = crypto.randomUUID();
  videos.clones.set(mine, { userId: USER, name: "Ma voix", ref: "ref-mine" });
  const used: unknown[] = [];
  const ok = harness({
    videos,
    services: servicesWith({
      motion: recordingRenderer(),
      voice: {
        synthesize(request) {
          used.push(request.voice);
          return createServices(PROVIDERS).voice.synthesize(request);
        },
      },
    }),
  });
  assertEquals(
    await ok.run(job("video_motion", { ...MOTION_INPUT, voice: { kind: "clone", id: mine } })),
    "waiting",
  );
  assertEquals(used[0], { kind: "clone", ref: "ref-mine" });
});

// --- Avatar

Deno.test("avatar video: the asset exists before the provider is called, and the provider is called once", async () => {
  let submissions = 0;
  let polls = 0;
  const holder: { h?: ReturnType<typeof harness> } = {};
  const video: Partial<VideoService> = {
    submitAvatarVideo(request) {
      assert(holder.h!.store.recorded.pending, "the asset row exists before the provider call");
      assertEquals(request.idempotencyKey, claimed.id);
      submissions++;
      return Promise.resolve({ taskId: "task-1" });
    },
    pollAvatarVideo() {
      polls++;
      if (polls === 1) return Promise.resolve({ state: "pending", progress: 0.4 });
      return Promise.resolve({
        state: "done",
        video: { data: new Uint8Array([0, 0, 0, 0, 102, 116, 121, 112]), mimeType: "video/mp4" },
        poster: { data: new Uint8Array([255, 216]), mimeType: "image/jpeg" },
        durationMs: 12_000,
      });
    },
  };
  const h = holder.h = harness({ services: servicesWith({ video }) });
  const claimed = job("video_avatar", AVATAR_INPUT);
  const folder = `${FOLDER_PREFIX}${claimed.id}`;

  assertEquals(await h.run(claimed), "waiting");
  assertEquals(h.store.recorded.delays, [15]);
  assertEquals((h.store.recorded.pending!.content.task as { id: string }).id, "task-1");
  assert(h.files.files.has(`${folder}/voice.wav`));

  // The browser is gone; the worker keeps coming back.
  assertEquals(await h.run(claimed), "waiting");
  assertEquals(await h.run(claimed), "completed");
  assertEquals(submissions, 1);
  const [asset] = h.store.recorded.completed!.assets;
  assertEquals(asset.id, h.store.recorded.pending!.id);
  assertEquals(asset.storage_path, `${folder}/video.mp4`);
  assertEquals((asset.content as Record<string, unknown>).poster_path, `${folder}/poster.jpg`);
  assertEquals((asset.content as Record<string, unknown>).duration_ms, 12_000);
});

Deno.test("avatar video: a failed provider video is submitted again by the next attempt", async () => {
  let submissions = 0;
  const h = harness({
    services: servicesWith({
      video: {
        submitAvatarVideo: () => Promise.resolve({ taskId: `task-${++submissions}` }),
        pollAvatarVideo: () =>
          Promise.resolve({ state: "failed", reason: "service_failed", retryable: true }),
      },
    }),
  });
  const claimed = job("video_avatar", AVATAR_INPUT);
  await h.run(claimed);
  assertEquals(await h.run(claimed), "failed");
  assertEquals(h.store.recorded.failed?.retryable, true);
  assertEquals(h.store.recorded.pending!.content.task, null);
  assertEquals(await h.run({ ...claimed, attempts: 2 }), "waiting");
  assertEquals(submissions, 2);
  // The speech recorded by the first attempt is reused.
  assertEquals(h.files.uploads.filter((p) => p.endsWith("voice.wav")).length, 1);
});

Deno.test("avatar video: with the development adapter, the whole flow runs and is flagged as a demonstration", async () => {
  const h = harness();
  const claimed = job("video_avatar", { ...AVATAR_INPUT, format: "16:9" });
  assertEquals(await h.run(claimed), "waiting");
  assertEquals(await h.run(claimed), "completed");
  const content = h.store.recorded.completed!.assets[0].content as Record<string, unknown>;
  assertEquals(content.simulated_video, true);
  assertEquals(content.width, 180);
});

Deno.test("avatar video: a photo avatar must belong to the creator", async () => {
  const videos = memoryVideos();
  const id = crypto.randomUUID();
  videos.avatars.set(id, { userId: crypto.randomUUID(), name: "Autre", ref: "a" });
  const h = harness({ videos });
  assertEquals(
    await h.run(job("video_avatar", { ...AVATAR_INPUT, avatar: { kind: "photo", id } })),
    "failed",
  );
  assertEquals(h.store.recorded.failed?.code, "media_not_found");
});

// --- The creator's avatars and voices

Deno.test("avatar from a photo: only a photo of this project, saved once even when retried", async () => {
  const files = memoryFiles();
  const photo = `${USER}/${PROJECT}/videos/sources/moi.jpg`;
  files.files.set(photo, { data: new Uint8Array([255, 216, 255]), mimeType: "image/jpeg" });
  const h = harness({ files });
  const claimed = job("avatar_create", { name: "Moi", photo_path: photo });
  assertEquals(await h.run(claimed), "completed");
  const id = h.store.recorded.completed!.output.avatar_id;
  assertEquals(h.videos.avatars.get(id as string)?.photoPath, photo);
  await h.run({ ...claimed, attempts: 2 });
  assertEquals(h.videos.avatars.size, 1);

  const elsewhere = `${crypto.randomUUID()}/${PROJECT}/videos/sources/autre.jpg`;
  assertEquals(await h.run(job("avatar_create", { name: "Autre", photo_path: elsewhere })), "failed");
  assertEquals(h.store.recorded.failed?.code, "invalid_input");
  assertEquals(
    await h.run(
      job("avatar_create", { name: "Absente", photo_path: `${USER}/${PROJECT}/videos/sources/absente.png` }),
    ),
    "failed",
  );
  assertEquals(h.store.recorded.failed?.code, "source_not_found");
});

Deno.test("voice clone: the sample is read from the project and the clone kept for the creator", async () => {
  const files = memoryFiles();
  const sample = `${USER}/${PROJECT}/videos/sources/voix.webm`;
  files.files.set(sample, { data: new Uint8Array([26, 69, 223, 163]), mimeType: "audio/webm" });
  const cloned: unknown[] = [];
  const h = harness({
    files,
    services: servicesWith({
      voice: {
        clone(request) {
          cloned.push(request.sample.mimeType);
          return Promise.resolve({ ref: "voice-ref" });
        },
      },
    }),
  });
  assertEquals(
    await h.run(job("voice_clone", { name: "Ma voix", sample_path: sample, consent: true })),
    "completed",
  );
  assertEquals(cloned, ["audio/webm"]);
  const id = h.store.recorded.completed!.output.voice_id as string;
  assertEquals(h.videos.clones.get(id)?.ref, "voice-ref");
});

// --- Services

Deno.test("voice: simulated speech lasts as long as the text would take to say", async () => {
  const voice = createServices(PROVIDERS).voice;
  assert(voice.simulated);
  const short = await voice.synthesize({ text: "Bonjour", voice: { kind: "stock", id: "fr-awa" } });
  const long = await voice.synthesize({ text: "x".repeat(300), voice: { kind: "stock", id: "fr-awa" } });
  assertEquals(long.durationMs, 20_000);
  assert(short.durationMs < long.durationMs);
  assertEquals(long.audio.data.byteLength, 44 + 8000 * 20);
  assert((await voice.voices()).some((v) => v.id === "fr-awa"));
  await assertRejects(
    () => voice.synthesize({ text: "x", voice: { kind: "stock", id: "Pas un id" } }),
    ServiceError,
  );
});

Deno.test("motion renderer: called with the shared secret; refusals and outages are told apart", async () => {
  const calls: { url: string; secret: string | null; body: unknown }[] = [];
  const answers = [202, 400, 503, 500];
  const env = {
    get: (name: string) =>
      ({ MOTION_RENDER_URL: "https://render.test/api", MOTION_RENDER_SECRET: "s".repeat(40) })[name],
  };
  const renderer = createMotionRenderer(() => Promise.resolve(motionConfigFromEnv(env)), (input, init) => {
    calls.push({
      url: String(input),
      secret: new Headers(init?.headers).get("x-render-secret"),
      body: JSON.parse(String(init?.body)),
    });
    return Promise.resolve(new Response("{}", { status: answers[calls.length - 1] }));
  });
  const spec = { version: 1, format: "9:16" } as unknown as MotionSpec;
  assertEquals(await renderer.render(spec), { state: "accepted" });
  assertEquals(calls[0], {
    url: "https://render.test/api",
    secret: "s".repeat(40),
    body: { version: 1, format: "9:16" },
  });
  const refused = await assertRejects(() => renderer.render(spec), ServiceError);
  assertEquals([refused.code, refused.retryable], ["invalid_request", false]);
  const misconfigured = await assertRejects(() => renderer.render(spec), ServiceError);
  assertEquals(misconfigured.retryable, false);
  const outage = await assertRejects(() => renderer.render(spec), ServiceError);
  assertEquals([outage.code, outage.retryable], ["service_unavailable", true]);

  // Not configured: a demonstration video, flagged as such, without any call.
  const demo = await createMotionRenderer(() => Promise.resolve(null)).render(spec);
  assert(demo.state === "done" && demo.simulated);
  assertEquals(calls.length, 4);
});

// --- Catalogue

Deno.test("media-catalog: signed-in creators with access only; a failing service is left out", async () => {
  const handler = createMediaCatalogHandler({
    authenticate: (req) => Promise.resolve(req.headers.get("Authorization") === "Bearer ok" ? USER : null),
    hasAccess: (userId) => Promise.resolve(userId === USER),
    catalog: () =>
      Promise.resolve({
        voices: { available: true, simulated: true, items: [] },
        avatars: { available: false, simulated: true, items: [] },
      }),
  });
  const post = (token?: string) =>
    new Request("http://x/media-catalog", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: "{}",
    });
  assertEquals((await handler(post())).status, 401);
  assertEquals((await handler(post("ok"))).status, 200);
  const body = await (await handler(post("ok"))).json();
  assertEquals(body.avatars.available, false);

  const denied = createMediaCatalogHandler({
    authenticate: () => Promise.resolve(crypto.randomUUID()),
    hasAccess: () => Promise.resolve(false),
    catalog: () => Promise.reject(new Error("not reached")),
  });
  assertEquals((await denied(post("x"))).status, 403);
});
