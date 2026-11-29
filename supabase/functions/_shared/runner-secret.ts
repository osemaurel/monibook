import type { SupabaseClient } from "./deps.ts";

/** True when the secret matches the one stored in the vault for the scheduled runners. */
export async function verifyRunnerSecret(admin: SupabaseClient, secret: string): Promise<boolean> {
  const { data, error } = await admin.rpc("verify_job_runner_secret", { p_secret: secret });
  if (error) throw new Error(`verify_job_runner_secret failed: ${error.message}`);
  return data === true;
}
