import type { SKRSContext2D } from "@napi-rs/canvas";

export interface TextLayout {
  lines: string[];
  size: number;
  lineHeight: number;
}

/** Splits a text into lines no wider than maxWidth, on word boundaries (a too long word stays whole). */
export function wrapText(ctx: SKRSContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = candidate;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The largest font size, from maxSize down, at which the text fits in maxLines lines of maxWidth.
 * Long texts get smaller, short punchlines stay big.
 */
export function fitText(
  ctx: SKRSContext2D,
  text: string,
  font: (size: number) => string,
  options: { maxWidth: number; maxLines: number; maxSize: number; minSize: number; lineHeight?: number },
): TextLayout {
  const lineHeight = options.lineHeight ?? 1.12;
  for (let size = options.maxSize; size >= options.minSize; size -= 2) {
    ctx.font = font(size);
    const lines = wrapText(ctx, text, options.maxWidth);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length <= options.maxLines && widest <= options.maxWidth) {
      return { lines, size, lineHeight: size * lineHeight };
    }
  }
  ctx.font = font(options.minSize);
  return {
    lines: wrapText(ctx, text, options.maxWidth),
    size: options.minSize,
    lineHeight: options.minSize * lineHeight,
  };
}

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/** Smooth start and end. */
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Fast start, soft landing. */
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** A little overshoot, for badges and buttons that "pop". */
export const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

/** Progress of an animation that starts at `start` seconds and lasts `duration` seconds. */
export const progress = (t: number, start: number, duration: number) => clamp((t - start) / duration);
