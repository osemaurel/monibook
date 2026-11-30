import { type Image, loadImage } from "@napi-rs/canvas";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RenderFailure, renderVideo } from "./render.js";
import type { RenderSpec, RenderStatus } from "./spec.js";

// One render, from the specification to the files in storage. The status file is written last:
// the server reads it to learn whether the video is there, and why not when it is not.

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_VOICE_BYTES = 15 * 1024 * 1024;
/** The platform stops the function at 300 s: leave time to report a failure. */
const RENDER_BUDGET_MS = 260_000;

type Fetch = typeof fetch;

async function download(fetcher: Fetch, url: string, maxBytes: number): Promise<Buffer> {
  let response: Response;
  try {
    response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new RenderFailure("input_unreachable");
  }
  if (!response.ok || !response.body) throw new RenderFailure("input_unavailable", String(response.status));
  if (Number(response.headers.get("content-length") ?? 0) > maxBytes) throw new RenderFailure("input_too_large");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new RenderFailure("input_too_large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function decode(bytes: Buffer): Promise<Image> {
  try {
    return await loadImage(bytes);
  } catch {
    throw new RenderFailure("input_invalid");
  }
}

async function upload(fetcher: Fetch, url: string, body: Buffer | string, contentType: string) {
  let lastStatus = "network";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetcher(url, {
        method: "PUT",
        body: typeof body === "string" ? body : new Uint8Array(body),
        headers: { "content-type": contentType, "x-upsert": "true", "cache-control": "max-age=3600" },
        redirect: "error",
        signal: AbortSignal.timeout(120_000),
      });
      if (response.ok) return;
      lastStatus = String(response.status);
      // A refused upload will be refused again.
      if (response.status < 500) break;
    } catch {
      lastStatus = "network";
    }
    await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
  }
  throw new RenderFailure("upload_failed", lastStatus);
}

export async function runRender(
  spec: RenderSpec,
  options: { fetch?: Fetch; log?: (message: string) => void } = {},
): Promise<RenderStatus> {
  const fetcher = options.fetch ?? fetch;
  const log = options.log ?? ((message: string) => console.log(message));
  const startedAt = Date.now();
  const workDir = await mkdtemp(join(tmpdir(), "render-"));
  let status: RenderStatus;
  try {
    const [images, cover, voices] = await Promise.all([
      Promise.all(spec.scenes.map(async (s) => s.image ? decode(await download(fetcher, s.image, MAX_IMAGE_BYTES)) : null)),
      spec.offer.cover ? download(fetcher, spec.offer.cover, MAX_IMAGE_BYTES).then(decode) : null,
      Promise.all(spec.scenes.map(async (s, i) => {
        if (!s.voice) return null;
        const path = join(workDir, `voice-${i}`);
        await writeFile(path, await download(fetcher, s.voice.url, MAX_VOICE_BYTES));
        return path;
      })),
    ]);
    const result = await renderVideo(spec, { images, cover, voices }, workDir, {
      deadline: startedAt + RENDER_BUDGET_MS,
    });
    await upload(fetcher, spec.output.poster, result.poster, "image/jpeg");
    await upload(fetcher, spec.output.video, await readFile(result.videoPath), "video/mp4");
    status = {
      status: "done",
      durationMs: result.durationMs,
      bytes: result.bytes,
      width: result.width,
      height: result.height,
    };
    log(`render done in ${Date.now() - startedAt} ms, ${result.bytes} bytes`);
  } catch (error) {
    const reason = error instanceof RenderFailure ? error.reason : "render_failed";
    log(`render failed after ${Date.now() - startedAt} ms: ${error instanceof Error ? error.message : String(error)}`);
    status = { status: "failed", reason };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
  try {
    await upload(fetcher, spec.output.status, JSON.stringify(status), "application/json");
  } catch {
    // The server stops waiting after a while and treats the render as failed.
    log("status upload failed");
  }
  return status;
}
