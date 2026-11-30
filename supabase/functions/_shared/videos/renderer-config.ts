import type { SupabaseClient } from "../deps.ts";
import { motionConfigFromEnv, type MotionRendererConfig } from "../services/video/motion.ts";

const CACHE_TTL_MS = 60_000;
let cached: { value: MotionRendererConfig | null; expiresAt: number } | null = null;

/** The renderer's address and shared secret, from the vault (or the environment in development). */
export async function readMotionRendererConfig(admin: SupabaseClient): Promise<MotionRendererConfig | null> {
  const fromEnv = motionConfigFromEnv();
  if (fromEnv) return fromEnv;
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const { data, error } = await admin.rpc("motion_renderer");
  if (error) throw new Error(`motion_renderer failed: ${error.message}`);
  const row = (data as { url: string | null; secret: string | null }[] | null)?.[0];
  const value = row?.url && row.secret ? { url: row.url, secret: row.secret } : null;
  cached = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}
