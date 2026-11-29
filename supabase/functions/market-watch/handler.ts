import { z } from "../_shared/deps.ts";
import { errorResponse, json, readJson } from "../_shared/http.ts";
import type { WatchOutcome } from "../_shared/market/watch.ts";

/** Longer than a run's time budget, so that a crashed worker frees its place on its own. */
export const LEASE_SECONDS = 300;

const Body = z.strictObject({});

export interface MarketWatchDeps {
  verifySecret(secret: string): Promise<boolean>;
  /** Takes the single-worker lease; false when another worker is already running. */
  claim(): Promise<boolean>;
  run(): Promise<WatchOutcome>;
  release(allDone: boolean): Promise<void>;
  /** Starts another worker at once when the run could not finish everything. */
  kick(): Promise<void>;
  waitUntil(work: Promise<unknown>): void;
  log(message: string, details?: Record<string, unknown>): void;
}

export function createMarketWatchHandler(deps: MarketWatchDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed", "Méthode non autorisée.");

    const secret = req.headers.get("x-job-runner-secret");
    if (!secret || !(await deps.verifySecret(secret))) {
      return errorResponse(401, "unauthorized", "Accès refusé.");
    }
    if (!Body.safeParse(await readJson(req)).success) {
      return errorResponse(400, "invalid_request", "La demande envoyée est invalide.");
    }
    if (!(await deps.claim())) return json({ started: false }, 202);

    deps.waitUntil(
      deps.run()
        .then(async (outcome) => {
          await deps.release(outcome.allDone);
          if (!outcome.allDone) await deps.kick();
          deps.log("market watch finished", { ...outcome.stats, allDone: outcome.allDone });
        })
        .catch(async (error) => {
          deps.log("market watch crashed", { detail: String(error) });
          await deps.release(false).catch(() => {});
        }),
    );
    return json({ started: true }, 202);
  };
}
