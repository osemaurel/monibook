import { assert, assertEquals, assertRejects } from "@std/assert";
import { createOpenAiImageAdapter, imageSize } from "../_shared/services/image/openai.ts";
import { ImageRequest } from "../_shared/services/image/index.ts";
import { createOpenAiTextAdapter } from "../_shared/services/text/openai.ts";
import { createTextService, TextRequest, type ValidTextRequest } from "../_shared/services/text/index.ts";
import { ServiceError } from "../_shared/services/types.ts";
import { z } from "../_shared/deps.ts";

interface Call {
  url: string;
  headers: Headers;
  body: unknown;
}

function fakeFetch(answer: (call: Call) => Response) {
  const calls: Call[] = [];
  const doFetch = ((input: string | URL | Request, init?: RequestInit) => {
    const body = init?.body;
    const call = {
      url: String(input),
      headers: new Headers(init?.headers),
      body: typeof body === "string" ? JSON.parse(body) : body,
    };
    calls.push(call);
    return Promise.resolve(answer(call));
  }) as typeof fetch;
  return { calls, doFetch };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const textAnswer = (text: string) => ({
  status: "completed",
  output: [
    { type: "reasoning", content: [] },
    { type: "message", content: [{ type: "output_text", text }] },
  ],
  usage: { input_tokens: 120, output_tokens: 80 },
});

Deno.test("openai text: prompt, instructions, images and JSON schema are sent; the key stays in the header", async () => {
  const { calls, doFetch } = fakeFetch(() => json(textAnswer('{"titles":["Cuisine express"]}')));
  const adapter = createOpenAiTextAdapter({
    apiKey: "sk-test",
    model: "model-x",
    effort: "low",
    fetch: doFetch,
  });
  const result = await adapter.generate(TextRequest.parse({
    prompt: "Propose des titres",
    instructions: "Réponds en français",
    format: "json",
    jsonSchema: { $schema: "https://json-schema.org/draft/2020-12/schema", type: "object" },
    maxOutputTokens: 2000,
    images: [{ data: new Uint8Array([1, 2, 3]), mimeType: "image/png" }],
  }));
  assertEquals(result.text, '{"titles":["Cuisine express"]}');
  assertEquals(result.usage, { inputTokens: 120, outputTokens: 80 });
  const [call] = calls;
  assertEquals(call.url, "https://api.openai.com/v1/responses");
  assertEquals(call.headers.get("authorization"), "Bearer sk-test");
  const body = call.body as {
    model: string;
    store: boolean;
    instructions: string;
    reasoning: unknown;
    max_output_tokens: number;
    input: { content: { type: string; text?: string; image_url?: string }[] }[];
    text: { format: { type: string; schema: unknown } };
  };
  assertEquals(body.model, "model-x");
  assertEquals(body.store, false);
  assertEquals(body.instructions, "Réponds en français");
  assertEquals(body.reasoning, { effort: "low" });
  assert(body.max_output_tokens > 2000, "room is kept for reasoning");
  assertEquals(body.input[0].content[0], { type: "input_text", text: "Propose des titres" });
  assertEquals(body.input[0].content[1].image_url, "data:image/png;base64,AQID");
  assertEquals(body.text.format.type, "json_schema");
  assertEquals(body.text.format.schema, { type: "object" }, "the meta keyword is dropped");
  assert(!JSON.stringify(body).includes("sk-test"), "the key never travels in the body");
});

Deno.test("openai text: the structured answer goes through our own validation", async () => {
  const { doFetch } = fakeFetch(() => json(textAnswer('```json\n{"titles":["A","B"]}\n```')));
  // The service picks its adapter from settings; the adapter reads the key from the environment.
  Deno.env.set("OPENAI_API_KEY", "sk-env");
  try {
    const adapter = createOpenAiTextAdapter({ fetch: doFetch });
    const answer = await adapter.generate(TextRequest.parse({ prompt: "x", format: "json" }));
    assertEquals(JSON.parse(answer.text.replace(/```(json)?/g, "")), { titles: ["A", "B"] });
  } finally {
    Deno.env.delete("OPENAI_API_KEY");
  }
  const service = createTextService("simulation");
  const parsed = await service.generateJson({ prompt: "titres" }, z.object({}).passthrough());
  assert(typeof parsed === "object");
});

Deno.test("openai text: errors become service errors with the right retry policy", async () => {
  const cases: [Response, string, boolean][] = [
    [json({ error: { code: "invalid_api_key", message: "bad key" } }, 401), "service_unavailable", false],
    [
      json({ error: { code: "model_not_found", message: "no such model" } }, 404),
      "service_unavailable",
      false,
    ],
    [json({ error: { code: "rate_limit_exceeded" } }, 429), "service_unavailable", true],
    [json({ error: { code: "insufficient_quota" } }, 429), "service_unavailable", false],
    [json({ error: { message: "boom" } }, 500), "service_failed", true],
    [json({ error: { code: "moderation_blocked" } }, 400), "content_rejected", false],
    [json({ error: { code: "invalid_value" } }, 400), "invalid_request", false],
    [
      json({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [] }),
      "service_failed",
      true,
    ],
    [
      json({
        status: "completed",
        output: [{ type: "message", content: [{ type: "refusal", refusal: "non" }] }],
      }),
      "content_rejected",
      false,
    ],
    [json({ status: "completed", output: [] }), "service_failed", true],
  ];
  for (const [response, code, retryable] of cases) {
    const { doFetch } = fakeFetch(() => response.clone());
    const adapter = createOpenAiTextAdapter({ apiKey: "sk-test", fetch: doFetch });
    const error = await assertRejects(
      () => adapter.generate(TextRequest.parse({ prompt: "x" })),
      ServiceError,
    );
    assertEquals([error.code, error.retryable], [code, retryable], error.message);
  }
});

Deno.test("openai text: without a key the service is unavailable, nothing is called", async () => {
  const { calls, doFetch } = fakeFetch(() => json(textAnswer("x")));
  Deno.env.delete("OPENAI_API_KEY");
  const adapter = createOpenAiTextAdapter({ fetch: doFetch });
  const error = await assertRejects(() => adapter.generate(TextRequest.parse({ prompt: "x" })), ServiceError);
  assertEquals([error.code, error.retryable, calls.length], ["service_unavailable", false, 0]);
});

const jpeg = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0));

Deno.test("openai image: a generation asks for light JPEG files at the closest size", async () => {
  const { calls, doFetch } = fakeFetch(() =>
    json({ data: [{ b64_json: jpeg }, { b64_json: jpeg }], usage: { output_tokens: 10 } })
  );
  const adapter = createOpenAiImageAdapter({
    apiKey: "sk-test",
    model: "gpt-image-2.6-sunburst",
    quality: "medium",
    fetch: doFetch,
  });
  const { images } = await adapter.generate(
    ImageRequest.parse({ prompt: "Couverture", width: 1024, height: 1536, count: 2 }),
  );
  assertEquals(images.length, 2);
  assertEquals(images[0].mimeType, "image/jpeg");
  assertEquals([...images[0].data.slice(0, 2)], [0xff, 0xd8]);
  const body = calls[0].body as Record<string, unknown>;
  assertEquals(calls[0].url, "https://api.openai.com/v1/images/generations");
  assertEquals(body, {
    model: "gpt-image-2.6-sunburst",
    prompt: "Couverture",
    n: 2,
    size: "1024x1536",
    quality: "medium",
    output_format: "jpeg",
    output_compression: 90,
  });
});

Deno.test("openai image: reference images are sent as an edit, named in the prompt", async () => {
  const { calls, doFetch } = fakeFetch(() => json({ data: [{ b64_json: jpeg }] }));
  const adapter = createOpenAiImageAdapter({
    apiKey: "sk-test",
    model: "gpt-image-2.6-sunburst",
    fetch: doFetch,
  });
  await adapter.generate(ImageRequest.parse({
    prompt: "Visuel produit",
    width: 1080,
    height: 1920,
    referenceImages: [
      { role: "style", data: new Uint8Array([1]), mimeType: "image/png" },
      { role: "product", data: new Uint8Array([2]), mimeType: "image/jpeg" },
    ],
  }));
  assertEquals(calls[0].url, "https://api.openai.com/v1/images/edits");
  const form = calls[0].body as FormData;
  assertEquals(form.getAll("image[]").length, 2);
  assertEquals(form.get("size"), "1088x1920");
  const prompt = String(form.get("prompt"));
  assert(prompt.startsWith("Image jointe 1 : référence de style"));
  assert(prompt.includes("Image jointe 2 : le produit"));
  assert(prompt.endsWith("Visuel produit"));
});

Deno.test("openai image: sizes follow what each model accepts", () => {
  assertEquals(imageSize("gpt-image-2.6-sunburst", 1080, 1080), "1088x1088");
  assertEquals(imageSize("gpt-image-2", 1080, 1920), "1088x1920");
  assertEquals(imageSize("gpt-image-1.5", 1080, 1920), "1024x1536");
  assertEquals(imageSize("gpt-image-1.5", 1920, 1080), "1536x1024");
  assertEquals(imageSize("gpt-image-1.5", 1080, 1080), "1024x1024");
});

Deno.test("openai image: an answer without image is a retryable failure", async () => {
  const { doFetch } = fakeFetch(() => json({ data: [] }));
  const adapter = createOpenAiImageAdapter({ apiKey: "sk-test", fetch: doFetch });
  const error = await assertRejects(
    () => adapter.generate(ImageRequest.parse({ prompt: "x" })),
    ServiceError,
  );
  assertEquals([error.code, error.retryable], ["service_failed", true]);
});

Deno.test("structured answers: one correction round shows the model its answer and what breaks the format", async () => {
  const calls: ValidTextRequest[] = [];
  const answers = ['{"titles":["A","B","C","D"]}', '{"titles":["A","B","C"]}'];
  const service = createTextService("fake", {
    fake: () => ({
      generate(request) {
        calls.push(request);
        return Promise.resolve({ text: answers[calls.length - 1] });
      },
    }),
  });
  const schema = z.object({ titles: z.array(z.string()).max(3) });
  const result = await service.generateJson({
    prompt: "Propose des titres",
    instructions: "En français",
    images: [{ data: new Uint8Array([1]), mimeType: "image/png" }],
  }, schema);
  assertEquals(result, { titles: ["A", "B", "C"] });
  assertEquals(calls.length, 2);
  assert(calls[0].instructions!.startsWith("En français\n"), "the caller's instructions come first");
  assert(calls[0].instructions!.includes("maxItems"), "the limits of the schema are recalled");
  assert(calls[1].prompt.includes("VOTRE RÉPONSE PRÉCÉDENTE\n" + answers[0]));
  assert(calls[1].prompt.includes("expected array to have <=3 items"));
  assertEquals(calls[1].images, [], "images are not sent again to fix the format");
});

Deno.test("structured answers: a second invalid answer is a retryable failure", async () => {
  let count = 0;
  const service = createTextService("fake", {
    fake: () => ({
      generate() {
        count++;
        return Promise.resolve({ text: "pas du JSON" });
      },
    }),
  });
  const error = await assertRejects(
    () => service.generateJson({ prompt: "x" }, z.object({ a: z.string() })),
    ServiceError,
  );
  assertEquals([error.code, error.retryable, count], ["service_failed", true, 2]);
});

Deno.test("openai image: a vector reference is left out, the image is still generated", async () => {
  const { calls, doFetch } = fakeFetch(() => json({ data: [{ b64_json: jpeg }] }));
  const adapter = createOpenAiImageAdapter({
    apiKey: "sk-test",
    model: "gpt-image-2.6-sunburst",
    fetch: doFetch,
  });
  await adapter.generate(ImageRequest.parse({
    prompt: "Visuel produit",
    width: 1080,
    height: 1080,
    referenceImages: [{ role: "product", data: new Uint8Array([60]), mimeType: "image/svg+xml" }],
  }));
  assertEquals(calls[0].url, "https://api.openai.com/v1/images/generations");
  assertEquals((calls[0].body as { prompt: string }).prompt, "Visuel produit");
});
