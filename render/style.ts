import { GlobalFonts } from "@napi-rs/canvas";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Style } from "./spec.js";

// The three animated templates: same choreography, their own palette, typography and shapes.

export interface Palette {
  background: [string, string];
  /** Soft shapes drifting in the background. */
  shapes: string;
  text: string;
  muted: string;
  accent: string;
  /** Text drawn on the accent colour (badge, button). */
  onAccent: string;
  card: string;
  /** Empty part of the progress bar. */
  track: string;
  titleFont: string;
  bodyFont: string;
  titleWeight: number;
}

export const PALETTES: Record<Style, Palette> = {
  impact: {
    background: ["#111827", "#1f2937"],
    shapes: "rgba(249, 115, 22, 0.16)",
    text: "#ffffff",
    muted: "rgba(255, 255, 255, 0.72)",
    accent: "#f97316",
    onAccent: "#111827",
    card: "rgba(255, 255, 255, 0.06)",
    track: "rgba(255, 255, 255, 0.2)",
    titleFont: "Inter",
    bodyFont: "Inter",
    titleWeight: 800,
  },
  elegant: {
    background: ["#0b1324", "#1e293b"],
    shapes: "rgba(212, 175, 55, 0.12)",
    text: "#f8f5ec",
    muted: "rgba(248, 245, 236, 0.7)",
    accent: "#d4af37",
    onAccent: "#0b1324",
    card: "rgba(212, 175, 55, 0.08)",
    track: "rgba(248, 245, 236, 0.2)",
    titleFont: "Playfair Display",
    bodyFont: "Inter",
    titleWeight: 700,
  },
  fresh: {
    background: ["#f0fdfa", "#e0f2fe"],
    shapes: "rgba(13, 148, 136, 0.14)",
    text: "#0f172a",
    muted: "rgba(15, 23, 42, 0.68)",
    accent: "#0d9488",
    onAccent: "#ffffff",
    card: "rgba(255, 255, 255, 0.75)",
    track: "rgba(15, 23, 42, 0.14)",
    titleFont: "Inter",
    bodyFont: "Inter",
    titleWeight: 800,
  },
};

const FONT_FILES: [string, string][] = [
  ["Inter_500Medium.ttf", "Inter"],
  ["Inter_700Bold.ttf", "Inter"],
  ["Inter_800ExtraBold.ttf", "Inter"],
  ["PlayfairDisplay_700Bold.ttf", "Playfair Display"],
];

let fontsLoaded = false;

/** Next to this module, or under the deployment root once compiled elsewhere. */
function fontDirectory(): string {
  const candidates = [fileURLToPath(new URL("./fonts/", import.meta.url)), join(process.cwd(), "render", "fonts")];
  const found = candidates.find((dir) => existsSync(join(dir, FONT_FILES[0][0])));
  if (!found) throw new Error("fonts not found");
  return found;
}

/** The templates only use fonts shipped with the renderer: the result is the same everywhere. */
export function loadFonts(): void {
  if (fontsLoaded) return;
  const dir = fontDirectory();
  for (const [file, family] of FONT_FILES) {
    if (!GlobalFonts.registerFromPath(join(dir, file), family)) throw new Error(`font not loaded: ${file}`);
  }
  fontsLoaded = true;
}
