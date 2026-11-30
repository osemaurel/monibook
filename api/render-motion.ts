import { waitUntil } from "@vercel/functions";
import { createHash, timingSafeEqual } from "node:crypto";
import { runRender } from "../render/run.js";
import { linksStayOn, RenderSpec } from "../render/spec.js";

// Motion renderer, called by the job runner only. It answers at once and keeps rendering after
// the response; the result lands in storage, with a status file the runner polls.

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** Constant-time comparison of two secrets of any length. */
function sameSecret(given: string | null, expected: string): boolean {
  if (!given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.MOTION_RENDER_SECRET;
  const storage = process.env.VITE_SUPABASE_URL;
  if (!secret || secret.length < 32 || !storage) return json({ error: "not_configured" }, 503);
  if (!sameSecret(request.headers.get("x-render-secret"), secret)) return json({ error: "unauthorized" }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const parsed = RenderSpec.safeParse(body);
  if (!parsed.success) return json({ error: "invalid_spec", issues: parsed.error.issues.slice(0, 5) }, 400);
  if (!linksStayOn(parsed.data, new URL(storage).origin)) return json({ error: "foreign_link" }, 400);

  waitUntil(runRender(parsed.data));
  return json({ accepted: true }, 202);
}
