import type { AvatarAdapter, StockAvatar } from "./index.ts";
import { placeholderVideo } from "./placeholder.ts";

function portrait(initial: string, background: string, skin: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160">` +
    `<rect width="120" height="160" fill="${background}"/>` +
    `<circle cx="60" cy="62" r="26" fill="${skin}"/>` +
    `<path d="M18 160c4-34 22-52 42-52s38 18 42 52z" fill="${skin}"/>` +
    `<text x="60" y="150" font-family="sans-serif" font-size="14" font-weight="700" fill="#fff" text-anchor="middle">${initial}</text>` +
    `</svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

const AVATARS: StockAvatar[] = [
  {
    id: "aminata-bureau",
    name: "Aminata",
    description: "Présentatrice, tenue de bureau",
    preview: portrait("A", "#0f766e", "#8d5524"),
  },
  {
    id: "yao-studio",
    name: "Yao",
    description: "Présentateur, fond de studio",
    preview: portrait("Y", "#1e3a8a", "#6b4423"),
  },
  {
    id: "fatou-exterieur",
    name: "Fatou",
    description: "Présentatrice, extérieur lumineux",
    preview: portrait("F", "#b45309", "#a0662f"),
  },
];

/**
 * Development adapter: costs nothing, calls nothing. A video takes a little while to be "made", so
 * the waiting and the progress can be seen; the result is a short video that says « Démonstration ».
 */
export function createSimulatedAvatarAdapter(): AvatarAdapter {
  const makingMs = Number(Deno.env.get("SIMULATION_LATENCY_MS") ?? 1200) * 15;
  return {
    avatars: () => Promise.resolve(AVATARS),
    createPhotoAvatar: () => Promise.resolve({ ref: `simulation-avatar-${crypto.randomUUID()}` }),
    submit: (request) =>
      Promise.resolve({
        taskId: `simulation-${request.format === "9:16" ? "v" : "h"}-${Date.now()}-${request.idempotencyKey}`,
      }),
    poll(taskId) {
      const [, orientation, submittedAt] = taskId.split("-");
      const elapsed = Date.now() - Number(submittedAt);
      if (elapsed < makingMs) return Promise.resolve({ state: "pending", progress: elapsed / makingMs });
      const { video, poster, durationMs, width, height } = placeholderVideo(
        orientation === "v" ? "9:16" : "16:9",
      );
      return Promise.resolve({ state: "done", video, poster, durationMs, width, height });
    },
  };
}
