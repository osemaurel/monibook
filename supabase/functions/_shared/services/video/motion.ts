import type { MotionSpec } from "../../videos/motion-spec.ts";
import { type BinaryFile, ServiceError } from "../types.ts";
import { placeholderVideo } from "./placeholder.ts";

// Motion design videos come from our own renderer (animated templates, music, mixing), not from a
// provider. It answers at once and renders in the background; the result lands in storage with a
// status file. Without a configured renderer, a demonstration video comes back immediately.

export type MotionSubmission =
  | { state: "accepted" }
  | {
    state: "done";
    /** True for the demonstration video made when no renderer is configured. */
    simulated: boolean;
    video: BinaryFile;
    poster?: BinaryFile;
    durationMs: number;
    width: number;
    height: number;
  };

export interface MotionRenderer {
  render(spec: MotionSpec): Promise<MotionSubmission>;
}

export interface MotionRendererConfig {
  url: string;
  secret: string;
}

type Fetch = typeof fetch;

/** Renderer settings from the environment (local development); null when absent. */
export function motionConfigFromEnv(
  env: { get(name: string): string | undefined } = Deno.env,
): MotionRendererConfig | null {
  const url = env.get("MOTION_RENDER_URL");
  const secret = env.get("MOTION_RENDER_SECRET");
  return url && secret ? { url, secret } : null;
}

export function createMotionRenderer(
  config: () => Promise<MotionRendererConfig | null> = () => Promise.resolve(motionConfigFromEnv()),
  fetcher: Fetch = fetch,
): MotionRenderer {
  return {
    async render(spec) {
      const settings = await config();
      if (!settings) return { state: "done", simulated: true, ...placeholderVideo(spec.format) };
      let response: Response;
      try {
        response = await fetcher(settings.url, {
          method: "POST",
          headers: { "content-type": "application/json", "x-render-secret": settings.secret },
          body: JSON.stringify(spec),
          signal: AbortSignal.timeout(30_000),
        });
      } catch (error) {
        throw new ServiceError("service_unavailable", true, `renderer unreachable: ${String(error)}`);
      }
      const detail = await response.text().catch(() => "");
      if (response.status === 202) return { state: "accepted" };
      if (response.status === 400) {
        throw new ServiceError("invalid_request", false, `renderer refused: ${detail}`);
      }
      // Wrong secret or renderer not configured: retrying will not help.
      if (response.status === 401 || response.status === 503) {
        throw new ServiceError("service_unavailable", false, `renderer ${response.status}: ${detail}`);
      }
      throw new ServiceError("service_unavailable", true, `renderer ${response.status}: ${detail}`);
    },
  };
}
