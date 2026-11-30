import type { BinaryFile } from "../types.ts";
import {
  HORIZONTAL_BASE64,
  HORIZONTAL_POSTER_BASE64,
  VERTICAL_BASE64,
  VERTICAL_POSTER_BASE64,
} from "./placeholder-data.ts";

function decode(base64: string, mimeType: string): BinaryFile {
  return { data: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), mimeType };
}

/** The demonstration video of the development adapters, in the requested orientation. */
export function placeholderVideo(format: "9:16" | "16:9") {
  const vertical = format === "9:16";
  return {
    video: decode(vertical ? VERTICAL_BASE64 : HORIZONTAL_BASE64, "video/mp4"),
    poster: decode(vertical ? VERTICAL_POSTER_BASE64 : HORIZONTAL_POSTER_BASE64, "image/jpeg"),
    width: vertical ? 270 : 480,
    height: vertical ? 480 : 270,
    durationMs: 3000,
  };
}
