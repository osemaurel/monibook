import { createCanvas } from "@napi-rs/canvas";
import ffmpegStatic from "ffmpeg-static";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { composeMusic, encodeWav, SAMPLE_RATE } from "./music.js";
import { audioGraph } from "./render.js";
import { runRender } from "./run.js";
import { linksStayOn, MAX_TOTAL_MS, RenderSpec, type RenderStatus } from "./spec.js";

const ORIGIN = "https://storage.test";

function spec(overrides: Partial<RenderSpec> = {}): RenderSpec {
  return RenderSpec.parse({
    version: 1,
    format: "16:9",
    style: "impact",
    music: "upbeat",
    scenes: [
      {
        kind: "hook",
        text: "Des repas sains en 20 minutes, même les soirs pressés",
        image: `${ORIGIN}/visual.png`,
        durationMs: 1600,
        voice: { url: `${ORIGIN}/voice-0.wav`, durationMs: 800 },
      },
      { kind: "cta", text: "Téléchargez le guide aujourd'hui", image: null, durationMs: 1600, voice: null },
    ],
    offer: {
      title: "Cuisine rapide",
      price: "5 000 FCFA",
      cta: "Je commande",
      guarantee: "Satisfait ou remboursé pendant 7 jours",
      cover: `${ORIGIN}/cover.png`,
    },
    output: { video: `${ORIGIN}/out/video.mp4`, poster: `${ORIGIN}/out/poster.jpg`, status: `${ORIGIN}/out/status.json` },
    ...overrides,
  });
}

function png(width: number, height: number, color: string): Buffer {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, Math.min(width, height) / 4, 0, Math.PI * 2);
  ctx.fill();
  return canvas.toBuffer("image/png");
}

function tone(seconds: number): Buffer {
  const length = Math.round(seconds * SAMPLE_RATE);
  const wave = new Float32Array(length).map((_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / SAMPLE_RATE));
  return encodeWav([wave, wave]);
}

/** Serves the inputs and keeps what the renderer uploads. */
function fakeStorage(files: Record<string, Buffer>) {
  const uploads = new Map<string, { body: Buffer; type: string | null }>();
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === "PUT") {
      const body = typeof init.body === "string" ? Buffer.from(init.body) : Buffer.from(init.body as Uint8Array);
      uploads.set(url.replace(ORIGIN, ""), { body, type: new Headers(init.headers).get("content-type") });
      return new Response("{}", { status: 200 });
    }
    const file = files[url.replace(ORIGIN, "")];
    return file ? new Response(new Uint8Array(file), { status: 200 }) : new Response("missing", { status: 404 });
  }) as typeof fetch;
  return { fetcher, uploads };
}

describe("render specification", () => {
  it("accepts a well-formed video and refuses one that is too long", () => {
    expect(() => spec()).not.toThrow();
    const scenes = Array.from({ length: 4 }, () => ({ kind: "point", text: "Point", image: null, durationMs: 25_000, voice: null }));
    expect(RenderSpec.safeParse({ ...spec(), scenes }).success).toBe(false);
    expect(4 * 25_000).toBeGreaterThan(MAX_TOTAL_MS);
  });

  it("only follows links to our own storage", () => {
    expect(linksStayOn(spec(), ORIGIN)).toBe(true);
    const foreign = spec({ offer: { ...spec().offer, cover: "https://elsewhere.test/cover.png" } });
    expect(linksStayOn(foreign, ORIGIN)).toBe(false);
    const sneaky = spec({ output: { ...spec().output, status: "https://storage.test.evil.test/status.json" } });
    expect(linksStayOn(sneaky, ORIGIN)).toBe(false);
  });
});

describe("music", () => {
  it("lasts as long as asked, stays under the ceiling and is the same every time", () => {
    for (const style of ["calm", "upbeat", "inspiring"] as const) {
      const [left, right] = composeMusic(style, 3);
      expect(left.length).toBe(3 * SAMPLE_RATE);
      const peak = [left, right].reduce((max, channel) => channel.reduce((m, v) => Math.max(m, Math.abs(v)), max), 0);
      expect(peak).toBeGreaterThan(0.5);
      expect(peak).toBeLessThanOrEqual(0.8001);
      expect(composeMusic(style, 3)[0]).toEqual(left);
    }
  });

  it("writes a valid WAV header", () => {
    const wav = encodeWav(composeMusic("calm", 1));
    expect(wav.subarray(0, 4).toString()).toBe("RIFF");
    expect(wav.subarray(8, 12).toString()).toBe("WAVE");
    expect(wav.readUInt32LE(24)).toBe(SAMPLE_RATE);
    expect(wav.length).toBe(44 + SAMPLE_RATE * 4);
  });

  it("places each voice at its scene and keeps the music under it", () => {
    const graph = audioGraph(spec(), [{ input: 2, delayMs: 250 }, { input: 3, delayMs: 4250 }]);
    expect(graph).toContain("[2:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=250:all=1[v0]");
    expect(graph).toContain("adelay=4250:all=1[v1]");
    expect(graph).toContain("amix=inputs=3:duration=first:normalize=0");
    expect(graph).toContain("volume=0.2");
    const silent = audioGraph(spec({ music: "none" }), []);
    expect(silent).toContain("[1:a]anull[bg]");
    expect(silent).not.toContain("amix");
  });
});

describe("full render", () => {
  it("renders, uploads the video and its poster, then reports success", async () => {
    const storage = fakeStorage({
      "/visual.png": png(1024, 1024, "#0ea5e9"),
      "/cover.png": png(600, 900, "#7c3aed"),
      "/voice-0.wav": tone(0.8),
    });
    const status = await runRender(spec(), { fetch: storage.fetcher, log: () => {} });
    expect(status).toMatchObject({ status: "done", durationMs: 3200, width: 1920, height: 1080 });

    const video = storage.uploads.get("/out/video.mp4");
    expect(video?.type).toBe("video/mp4");
    expect(video?.body.subarray(4, 8).toString()).toBe("ftyp");
    const poster = storage.uploads.get("/out/poster.jpg");
    expect(poster?.body.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    const reported = JSON.parse(storage.uploads.get("/out/status.json")!.body.toString()) as RenderStatus;
    expect(reported).toEqual(status);

    // The file really holds an H.264 video in Full HD and an AAC track.
    const dir = mkdtempSync(join(tmpdir(), "render-test-"));
    writeFileSync(join(dir, "v.mp4"), video!.body);
    const probe = spawnSync(ffmpegStatic!, ["-hide_banner", "-i", join(dir, "v.mp4")], { encoding: "utf8" });
    expect(probe.stderr).toMatch(/Video: h264.*1920x1080/);
    expect(probe.stderr).toMatch(/Audio: aac/);
    expect(probe.stderr).toMatch(/Duration: 00:00:03\.[12]/);
  }, 120_000);

  it("reports a missing input as a failure instead of rendering without it", async () => {
    const storage = fakeStorage({ "/cover.png": png(600, 900, "#7c3aed"), "/voice-0.wav": tone(0.8) });
    const status = await runRender(spec(), { fetch: storage.fetcher, log: () => {} });
    expect(status).toEqual({ status: "failed", reason: "input_unavailable" });
    expect(storage.uploads.has("/out/video.mp4")).toBe(false);
    expect(JSON.parse(storage.uploads.get("/out/status.json")!.body.toString())).toEqual(status);
  });
});
