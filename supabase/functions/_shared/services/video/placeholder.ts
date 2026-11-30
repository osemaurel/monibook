import type { BinaryFile } from "../types.ts";
import { VERTICAL_BASE64 } from "./placeholder-data.ts";

/** The demonstration video of the development adapters: silent, a few frames, 180 × 320, whatever the format asked. */
export function placeholderVideo(_format: "9:16" | "16:9") {
  const video: BinaryFile = {
    data: Uint8Array.from(atob(VERTICAL_BASE64), (c) => c.charCodeAt(0)),
    mimeType: "video/mp4",
  };
  return { video, width: 180, height: 320, durationMs: 3000 };
}
