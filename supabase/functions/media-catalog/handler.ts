import { z } from "../_shared/deps.ts";
import { corsHeaders, errorResponse, json, readJson } from "../_shared/http.ts";
import type { StockAvatar } from "../_shared/services/video/index.ts";
import type { StockVoice } from "../_shared/services/voice/index.ts";

const Body = z.strictObject({});

/** One part of the catalogue: absent when its service is not available, flagged when simulated. */
export interface CatalogPart<T> {
  available: boolean;
  simulated: boolean;
  items: T[];
}

export interface MediaCatalog {
  voices: CatalogPart<StockVoice>;
  avatars: CatalogPart<StockAvatar>;
}

export interface MediaCatalogDeps {
  /** User id from the verified bearer token, or null. Never from the body. */
  authenticate(req: Request): Promise<string | null>;
  hasAccess(userId: string): Promise<boolean>;
  catalog(): Promise<MediaCatalog>;
}

/** The voices and presenters of the catalogue, under Monibook names only. */
export function createMediaCatalogHandler(deps: MediaCatalogDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed", "Méthode non autorisée.");

    const userId = await deps.authenticate(req);
    if (!userId) {
      return errorResponse(401, "unauthorized", "Votre session a expiré. Veuillez vous reconnecter.");
    }
    if (!Body.safeParse((await readJson(req)) ?? {}).success) {
      return errorResponse(400, "invalid_request", "La demande envoyée est invalide.");
    }
    if (!(await deps.hasAccess(userId))) {
      return errorResponse(403, "access_denied", "Votre compte n'a pas accès à Monibook.");
    }
    try {
      return json(await deps.catalog());
    } catch (error) {
      console.error("media-catalog failed", error);
      return errorResponse(
        503,
        "unavailable",
        "Le catalogue des voix et des présentateurs est momentanément indisponible.",
      );
    }
  };
}

/** A service that fails is left out rather than failing the whole catalogue. */
export async function catalogPart<T>(simulated: boolean, load: () => Promise<T[]>): Promise<CatalogPart<T>> {
  try {
    return { available: true, simulated, items: await load() };
  } catch (error) {
    console.error("catalogue part unavailable", error);
    return { available: false, simulated, items: [] };
  }
}
