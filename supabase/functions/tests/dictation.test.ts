import { assert, assertEquals, assertRejects } from "@std/assert";
import { audioType, createDictationHandler, type DictationDeps } from "../dictation/handler.ts";
import { createTextService } from "../_shared/services/text/index.ts";
import { createOpenAiTextAdapter } from "../_shared/services/text/openai.ts";
import { ServiceError } from "../_shared/services/types.ts";

const URL_ = "https://x.supabase.co/functions/v1/dictation";

function deps(overrides: Partial<DictationDeps> = {}) {
  const seen: { claimed: string[]; transcribed: { size: number; mimeType: string; language?: string }[] } = {
    claimed: [],
    transcribed: [],
  };
  const base: DictationDeps = {
    authenticate: (req) =>
      Promise.resolve(req.headers.get("Authorization") === "Bearer good" ? "user-1" : null),
    available: () => Promise.resolve(true),
    claim: (userId) => {
      seen.claimed.push(userId);
      return Promise.resolve("ok");
    },
    transcribe: (audio, mimeType, language) => {
      seen.transcribed.push({ size: audio.length, mimeType, language });
      return Promise.resolve("  Des mamans pressées qui travaillent.  ");
    },
  };
  return { deps: { ...base, ...overrides }, seen };
}

function recording(options: { type?: string; size?: number; language?: string; userId?: string } = {}) {
  const form = new FormData();
  form.append(
    "audio",
    new File([new Uint8Array(options.size ?? 2048)], "dictee.webm", {
      type: options.type ?? "audio/webm;codecs=opus",
    }),
  );
  if (options.language) form.append("language", options.language);
  if (options.userId) form.append("user_id", options.userId);
  return new Request(URL_, { method: "POST", headers: { Authorization: "Bearer good" }, body: form });
}

const status = (token = "good") =>
  new Request(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "status" }),
  });

Deno.test("dictation: the identity comes from the token only", async () => {
  const { deps: d, seen } = deps();
  const handler = createDictationHandler(d);
  assertEquals((await handler(status("bad"))).status, 401);
  const response = await handler(recording({ userId: "someone-else" }));
  assertEquals(response.status, 200);
  assertEquals(seen.claimed, ["user-1"]);
});

Deno.test("dictation: tells whether the microphone can be offered", async () => {
  assertEquals(await (await createDictationHandler(deps().deps)(status())).json(), { available: true });
  const down = deps({ available: () => Promise.reject(new Error("settings unreadable")) }).deps;
  assertEquals(await (await createDictationHandler(down)(status())).json(), { available: false });
  const bad = new Request(URL_, {
    method: "POST",
    headers: { Authorization: "Bearer good", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "status", extra: 1 }),
  });
  assertEquals((await createDictationHandler(deps().deps)(bad)).status, 400);
});

Deno.test("dictation: transcribes the recording and trims the text", async () => {
  const { deps: d, seen } = deps();
  const response = await createDictationHandler(d)(recording({ language: "fr", type: "audio/mp4" }));
  assertEquals(response.status, 200);
  assertEquals(await response.json(), { text: "Des mamans pressées qui travaillent." });
  assertEquals(seen.transcribed, [{ size: 2048, mimeType: "audio/mp4", language: "fr" }]);
});

Deno.test("dictation: refuses what it cannot read, before counting it", async () => {
  const { deps: d, seen } = deps();
  const handler = createDictationHandler(d);
  assertEquals((await handler(recording({ type: "video/mp4" }))).status, 400);
  assertEquals((await handler(recording({ size: 0 }))).status, 400);
  assertEquals((await handler(recording({ language: "de" }))).status, 400);
  const tooLong = await handler(recording({ size: 4 * 1024 * 1024 + 1 }));
  assertEquals(tooLong.status, 413);
  assertEquals(seen.claimed, []);
  assertEquals(seen.transcribed, []);
});

Deno.test("dictation: access and quota are checked before the transcription", async () => {
  const denied = deps({ claim: () => Promise.resolve("access_denied") });
  assertEquals((await createDictationHandler(denied.deps)(recording())).status, 403);
  const quota = deps({ claim: () => Promise.resolve("quota_exceeded") });
  const response = await createDictationHandler(quota.deps)(recording());
  assertEquals(response.status, 429);
  const body = await response.json();
  assert(!/illimit/i.test(body.error.message));
  assertEquals(quota.seen.transcribed, []);
  assertEquals(denied.seen.transcribed, []);
});

Deno.test("dictation: silence and service failures become French messages", async () => {
  const silent = deps({ transcribe: () => Promise.resolve("   ") });
  assertEquals((await createDictationHandler(silent.deps)(recording())).status, 422);
  const failing = deps({
    transcribe: () => Promise.reject(new ServiceError("service_failed", true, "openai 500: boom")),
  });
  const response = await createDictationHandler(failing.deps)(recording());
  assertEquals(response.status, 503);
  const body = await response.json();
  assert(!/openai/i.test(JSON.stringify(body)));
});

Deno.test("dictation: browser audio names map to the formats the service reads", () => {
  assertEquals(audioType("audio/webm;codecs=opus"), "audio/webm");
  assertEquals(audioType("audio/x-m4a"), "audio/mp4");
  assertEquals(audioType("AUDIO/OGG; codecs=opus"), "audio/ogg");
  assertEquals(audioType("audio/aac"), null);
  assertEquals(audioType("video/webm"), null);
});

function fakeFetch(answer: (form: FormData, url: string) => Response) {
  const forms: FormData[] = [];
  const doFetch = ((input: string | URL | Request, init?: RequestInit) => {
    forms.push(init?.body as FormData);
    return Promise.resolve(answer(init?.body as FormData, String(input)));
  }) as typeof fetch;
  return { forms, doFetch };
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.test("text service: transcribes through the provider, with the language and a file name it reads", async () => {
  const { forms, doFetch } = fakeFetch((_form, url) => {
    assert(url.endsWith("/audio/transcriptions"));
    return jsonResponse({ text: " Bonjour. " });
  });
  const service = createTextService("openai", {
    openai: () => createOpenAiTextAdapter({ apiKey: "sk-test", transcribeModel: "model-a", fetch: doFetch }),
  });
  assert(service.canTranscribe());
  const result = await service.transcribe({
    audio: new Uint8Array(10),
    mimeType: "audio/webm",
    language: "fr",
  });
  assertEquals(result.text, "Bonjour.");
  const form = forms[0];
  assertEquals(form.get("model"), "model-a");
  assertEquals(form.get("language"), "fr");
  assertEquals((form.get("file") as File).name, "dictee.webm");
});

Deno.test("text service: a refused model falls back once to the long-standing one", async () => {
  const { forms, doFetch } = fakeFetch((form) =>
    form.get("model") === "model-gone"
      ? jsonResponse({ error: { code: "model_not_found", message: "The model does not exist" } }, 404)
      : jsonResponse({ text: "Texte" })
  );
  const adapter = createOpenAiTextAdapter({
    apiKey: "sk-test",
    transcribeModel: "model-gone",
    fetch: doFetch,
  });
  assertEquals(
    (await adapter.transcribe!({ audio: new Uint8Array(4), mimeType: "audio/mp4" })).text,
    "Texte",
  );
  assertEquals(forms.map((form) => form.get("model")), ["model-gone", "whisper-1"]);

  const failing = fakeFetch(() => jsonResponse({ error: { message: "Invalid file format." } }, 400));
  const strict = createOpenAiTextAdapter({ apiKey: "sk-test", fetch: failing.doFetch });
  await assertRejects(
    () => strict.transcribe!({ audio: new Uint8Array(4), mimeType: "audio/ogg" }),
    ServiceError,
  );
  assertEquals(failing.forms.length, 1);
});

Deno.test("text service: no transcription without a provider that can do it", async () => {
  const simulated = createTextService("simulation");
  assert(!simulated.canTranscribe());
  await assertRejects(
    () => simulated.transcribe({ audio: new Uint8Array(4), mimeType: "audio/webm" }),
    ServiceError,
  );
  assert(!createTextService("unknown").canTranscribe());
  const previous = Deno.env.get("OPENAI_API_KEY");
  Deno.env.delete("OPENAI_API_KEY");
  try {
    assert(!createTextService("openai").canTranscribe());
  } finally {
    if (previous) Deno.env.set("OPENAI_API_KEY", previous);
  }
  await assertRejects(
    () => createTextService("openai").transcribe({ audio: new Uint8Array(0), mimeType: "audio/webm" }),
    ServiceError,
  );
});
