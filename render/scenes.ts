import { type Canvas, createCanvas, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import { FORMATS, type RenderSpec, type Scene } from "./spec.js";
import { PALETTES, type Palette } from "./style.js";
import { clamp, easeInOut, easeOut, easeOutBack, fitText, progress } from "./text.js";

// The animated templates. Every scene follows the same choreography: its elements enter one after
// the other, the text appears word by word, everything leaves together before the next scene.
// Times are in seconds.

export const ENTER_SECONDS = 0.6;
export const EXIT_SECONDS = 0.35;
const WORD_SECONDS = 0.45;

export interface Inputs {
  /** One per scene, null when the scene has no visual. */
  images: (Image | null)[];
  cover: Image | null;
}

export interface Timeline {
  starts: number[];
  durations: number[];
  total: number;
}

export function timeline(spec: RenderSpec): Timeline {
  const durations = spec.scenes.map((s) => s.durationMs / 1000);
  const starts: number[] = [];
  let at = 0;
  for (const d of durations) {
    starts.push(at);
    at += d;
  }
  return { starts, durations, total: at };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Align = "left" | "center";

/** A piece of a scene: its height for the layout, then how to draw it once placed. */
interface Item {
  height: number;
  gapAfter: number;
  draw(t: number, top: number): void;
}

interface Word {
  text: string;
  x: number;
  /** Middle of the line, from the top of the block. */
  y: number;
  delay: number;
}

function roundRectPath(ctx: SKRSContext2D, box: Box, radius: number) {
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, radius);
}

/** Soft shadows are slow to blur: each one is drawn once, then stamped on every frame. */
function shadowStamp(w: number, h: number, radius: number, color: string): { canvas: Canvas; pad: number } {
  const pad = 60;
  const canvas = createCanvas(Math.ceil(w + pad * 2), Math.ceil(h + pad * 2));
  const ctx = canvas.getContext("2d");
  ctx.shadowColor = color;
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = color;
  roundRectPath(ctx, { x: pad, y: pad, w, h }, radius);
  ctx.fill();
  return { canvas, pad };
}

/** The largest frame of the image's own shape within the room given: the whole visual stays visible. */
function fitBox(image: Image, maxW: number, maxH: number): { w: number; h: number } {
  const ratio = image.width / image.height;
  const w = Math.min(maxW, maxH * ratio);
  return { w, h: w / ratio };
}

/** The image resized once to slightly more than its frame, so each frame only scales it a little. */
function prepareImage(image: Image, box: { w: number; h: number }, margin = 1.08): Canvas {
  const scale = Math.max(box.w / image.width, box.h / image.height) * margin;
  const canvas = createCanvas(Math.ceil(image.width * scale), Math.ceil(image.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function createPainter(ctx: SKRSContext2D, spec: RenderSpec, inputs: Inputs) {
  const { width: W, height: H } = FORMATS[spec.format];
  const vertical = spec.format === "9:16";
  const palette: Palette = PALETTES[spec.style];
  const time = timeline(spec);
  const margin = vertical ? 90 : 120;

  const titleFont = (size: number) => `${palette.titleWeight} ${size}px "${palette.titleFont}"`;
  const bodyFont = (weight: number) => (size: number) => `${weight} ${size}px "${palette.bodyFont}"`;

  // --- Background: a gradient and slow drifting blobs, drawn small then stretched (they are blurry anyway).
  const bgScale = 4;
  const bg = createCanvas(W / bgScale, H / bgScale);
  const bgCtx = bg.getContext("2d");
  const blobs = [
    { x: 0.15, y: 0.2, r: 0.42, speed: 0.21 },
    { x: 0.85, y: 0.55, r: 0.38, speed: 0.17 },
    { x: 0.35, y: 0.95, r: 0.36, speed: 0.13 },
  ];
  const transparent = palette.shapes.replace(/[\d.]+\)$/, "0)");

  function drawBackground(T: number) {
    const w = bg.width, h = bg.height;
    const gradient = bgCtx.createLinearGradient(0, 0, w * 0.35, h);
    gradient.addColorStop(0, palette.background[0]);
    gradient.addColorStop(1, palette.background[1]);
    bgCtx.fillStyle = gradient;
    bgCtx.fillRect(0, 0, w, h);
    blobs.forEach((b, i) => {
      const x = w * (b.x + 0.1 * Math.sin(T * b.speed * 2 + i * 1.7));
      const y = h * (b.y + 0.07 * Math.cos(T * b.speed * 1.6 + i * 2.3));
      const r = b.r * Math.max(w, h);
      const radial = bgCtx.createRadialGradient(x, y, 0, x, y, r);
      radial.addColorStop(0, palette.shapes);
      radial.addColorStop(1, transparent);
      bgCtx.fillStyle = radial;
      bgCtx.fillRect(x - r, y - r, r * 2, r * 2);
    });
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(bg, 0, 0, W, H);
  }

  // --- Building blocks.

  function textItem(
    text: string,
    options: {
      font: (size: number) => string;
      color: string;
      x: number;
      width: number;
      align: Align;
      maxLines: number;
      maxSize: number;
      minSize: number;
      delay: number;
      stagger?: number;
      gapAfter: number;
    },
  ): Item {
    const layout = fitText(ctx, text, options.font, {
      maxWidth: options.width,
      maxLines: options.maxLines,
      maxSize: options.maxSize,
      minSize: options.minSize,
    });
    const font = options.font(layout.size);
    ctx.font = font;
    const space = ctx.measureText(" ").width;
    const words: Word[] = [];
    const count = layout.lines.reduce((n, line) => n + line.split(" ").length, 0);
    // The whole sentence is readable within about a second, however long it is.
    const stagger = options.stagger ?? Math.min(0.09, 1.1 / Math.max(1, count));
    let index = 0;
    layout.lines.forEach((line, li) => {
      const lineWidth = ctx.measureText(line).width;
      let x = options.align === "center" ? options.x + (options.width - lineWidth) / 2 : options.x;
      for (const part of line.split(" ")) {
        words.push({ text: part, x, y: li * layout.lineHeight + layout.lineHeight / 2, delay: options.delay + index * stagger });
        x += ctx.measureText(part).width + space;
        index += 1;
      }
    });
    return {
      height: layout.lines.length * layout.lineHeight,
      gapAfter: options.gapAfter,
      draw(t, top) {
        ctx.font = font;
        ctx.fillStyle = options.color;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        const base = ctx.globalAlpha;
        for (const word of words) {
          const p = easeOut(progress(t, word.delay, WORD_SECONDS));
          if (p <= 0) continue;
          ctx.globalAlpha = base * p;
          ctx.fillText(word.text, word.x, top + word.y + (1 - p) * layout.size * 0.45);
        }
        ctx.globalAlpha = base;
      },
    };
  }

  function pillItem(
    label: string,
    options: { x: number; width: number; align: Align; size: number; weight: number; delay: number; gapAfter: number; pulse?: boolean },
  ): Item {
    const font = bodyFont(options.weight)(options.size);
    ctx.font = font;
    const padX = options.size * 1.1;
    const height = options.size * 2.1;
    const width = Math.min(options.width, ctx.measureText(label).width + padX * 2);
    const left = options.align === "center" ? options.x + (options.width - width) / 2 : options.x;
    return {
      height,
      gapAfter: options.gapAfter,
      draw(t, top) {
        const p = progress(t, options.delay, 0.5);
        if (p <= 0) return;
        const pulse = options.pulse ? 1 + 0.025 * Math.sin(Math.max(0, t - options.delay - 0.5) * 4.2) : 1;
        const scale = easeOutBack(p) * pulse;
        const cx = left + width / 2, cy = top + height / 2;
        const base = ctx.globalAlpha;
        ctx.save();
        ctx.globalAlpha = base * clamp(p * 2);
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        ctx.fillStyle = palette.accent;
        roundRectPath(ctx, { x: -width / 2, y: -height / 2, w: width, h: height }, height / 2);
        ctx.fill();
        ctx.font = font;
        ctx.fillStyle = palette.onAccent;
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        ctx.fillText(label, 0, 2, width - padX);
        ctx.restore();
      },
    };
  }

  function barItem(options: { x: number; width: number; align: Align; delay: number; gapAfter: number }): Item {
    const barWidth = 140, barHeight = 12;
    return {
      height: barHeight,
      gapAfter: options.gapAfter,
      draw(t, top) {
        const p = easeOut(progress(t, options.delay, 0.6));
        if (p <= 0) return;
        const w = barWidth * p;
        const left = options.align === "center" ? options.x + (options.width - w) / 2 : options.x;
        ctx.fillStyle = palette.accent;
        roundRectPath(ctx, { x: left, y: top, w, h: barHeight }, barHeight / 2);
        ctx.fill();
      },
    };
  }

  /** A framed picture that slowly zooms (the "Ken Burns" effect). */
  function pictureItem(
    image: Image,
    box: { x: number; w: number; h: number },
    options: { index: number; radius: number; delay: number; gapAfter: number; float?: boolean },
  ): Item {
    const prepared = prepareImage(image, box);
    const shadow = shadowStamp(box.w, box.h, options.radius, "rgba(0, 0, 0, 0.35)");
    const direction = options.index % 2 === 0 ? 1 : -1;
    return {
      height: box.h,
      gapAfter: options.gapAfter,
      draw(t, top) {
        const p = easeOut(progress(t, options.delay, ENTER_SECONDS));
        if (p <= 0) return;
        const float = options.float ? Math.sin(t * 1.9) * 8 : 0;
        const frame = { x: box.x, y: top + (1 - p) * 50 + float, w: box.w, h: box.h };
        const base = ctx.globalAlpha;
        ctx.save();
        ctx.globalAlpha = base * p;
        const scale = 0.94 + 0.06 * p;
        ctx.translate(frame.x + frame.w / 2, frame.y + frame.h / 2);
        ctx.scale(scale, scale);
        ctx.translate(-frame.w / 2, -frame.h / 2);
        ctx.drawImage(shadow.canvas, -shadow.pad, -shadow.pad);
        roundRectPath(ctx, { x: 0, y: 0, w: frame.w, h: frame.h }, options.radius);
        ctx.clip();
        // From 1 to 1.06 over ten seconds, drifting a little sideways: the visuals carry text, it stays readable.
        const zoom = (1 + Math.min(1, t / 10) * 0.06) / 1.08;
        const dw = prepared.width * zoom, dh = prepared.height * zoom;
        const pan = Math.min(1, t / 10) * 0.3 * direction;
        const x = (frame.w - dw) / 2 + pan * (dw - frame.w) / 2;
        const y = (frame.h - dh) / 2;
        ctx.drawImage(prepared, x, y, dw, dh);
        ctx.restore();
      },
    };
  }

  /** Stacks the items and centers them vertically in the area. */
  function stack(items: Item[], area: { y: number; h: number }) {
    const total = items.reduce((sum, item, i) => sum + item.height + (i < items.length - 1 ? item.gapAfter : 0), 0);
    let top = area.y + Math.max(0, (area.h - total) / 2);
    const placed = items.map((item) => {
      const at = top;
      top += item.height + item.gapAfter;
      return { item, top: at };
    });
    return (t: number) => placed.forEach(({ item, top }) => item.draw(t, top));
  }

  // --- Scenes.

  let pointNumber = 0;

  function messageScene(scene: Scene, index: number, image: Image | null) {
    const hook = scene.kind === "hook";
    const kicker = (x: number, width: number, align: Align): Item =>
      hook
        ? barItem({ x, width, align, delay: 0.1, gapAfter: 44 })
        : pillItem(String(pointNumber).padStart(2, "0"), {
          x,
          width,
          align,
          size: 38,
          weight: 700,
          delay: 0.1,
          gapAfter: 40,
        });
    if (!hook) pointNumber += 1;

    const sizes = image
      ? { maxSize: hook ? (vertical ? 104 : 96) : (vertical ? 92 : 84), minSize: vertical ? 56 : 48, maxLines: vertical ? 4 : 5 }
      : { maxSize: hook ? (vertical ? 128 : 120) : (vertical ? 112 : 104), minSize: 60, maxLines: vertical ? 6 : 4 };

    const message = (x: number, width: number, align: Align, delay: number) =>
      textItem(scene.text, {
        font: titleFont,
        color: palette.text,
        x,
        width,
        align,
        ...sizes,
        delay,
        gapAfter: 0,
      });

    if (image && vertical) {
      const box = fitBox(image, W - margin * 2, 820);
      const picture = stack([pictureItem(image, { x: (W - box.w) / 2, ...box }, { index, radius: 40, delay: 0, gapAfter: 0 })], { y: 240, h: 820 });
      const text = stack([kicker(margin, W - margin * 2, "center"), message(margin, W - margin * 2, "center", 0.3)], { y: 1120, h: 560 });
      return (t: number) => {
        picture(t);
        text(t);
      };
    }
    if (image) {
      const box = fitBox(image, 800, 800);
      const picture = stack([pictureItem(image, { x: 1000 + (800 - box.w) / 2, ...box }, { index, radius: 40, delay: 0, gapAfter: 0 })], { y: 140, h: 800 });
      const text = stack([kicker(margin, 800, "left"), message(margin, 800, "left", 0.3)], { y: 140, h: 800 });
      return (t: number) => {
        picture(t);
        text(t);
      };
    }
    const width = vertical ? W - margin * 2 : 1500;
    const x = (W - width) / 2;
    return stack([kicker(x, width, "center"), message(x, width, "center", 0.2)], vertical ? { y: 260, h: 1400 } : { y: 140, h: 800 });
  }

  function ctaScene(scene: Scene, index: number) {
    const offer = spec.offer;
    const cover = inputs.cover ?? inputs.images[index];
    const sideBySide = !vertical && cover !== null;
    const column = sideBySide ? { x: 860, width: 940 } : { x: margin, width: W - margin * 2 };
    const align: Align = sideBySide ? "left" : "center";

    const details: Item[] = [
      textItem(scene.text, {
        font: titleFont,
        color: palette.text,
        x: column.x,
        width: column.width,
        align,
        maxLines: 3,
        maxSize: cover ? (vertical ? 88 : 80) : (vertical ? 112 : 104),
        minSize: 48,
        delay: 0.3,
        gapAfter: 44,
      }),
    ];
    if (offer.price) {
      details.push(textItem(offer.price, {
        font: bodyFont(800),
        color: palette.accent,
        x: column.x,
        width: column.width,
        align,
        maxLines: 1,
        maxSize: vertical ? 96 : 88,
        minSize: 48,
        delay: 0.8,
        stagger: 0.05,
        gapAfter: 40,
      }));
    }
    if (offer.cta) {
      details.push(pillItem(offer.cta, {
        x: column.x,
        width: column.width,
        align,
        size: vertical ? 44 : 40,
        weight: 700,
        delay: 1.1,
        gapAfter: 40,
        pulse: true,
      }));
    }
    if (offer.guarantee) {
      details.push(textItem(offer.guarantee, {
        font: bodyFont(500),
        color: palette.muted,
        x: column.x,
        width: column.width,
        align,
        maxLines: 2,
        maxSize: vertical ? 34 : 30,
        minSize: 24,
        delay: 1.4,
        stagger: 0.02,
        gapAfter: 0,
      }));
    }
    details[details.length - 1].gapAfter = 0;

    if (!cover) return stack(details, vertical ? { y: 260, h: 1400 } : { y: 140, h: 800 });

    // The cover takes the room left by the text, within reason.
    const detailsHeight = details.reduce((sum, item) => sum + item.height + item.gapAfter, 0);
    const maxBox = sideBySide ? { w: 560, h: 780 } : { w: 600, h: Math.max(360, Math.min(760, 1440 - detailsHeight - 64)) };
    const ratio = cover.width / cover.height;
    const w = Math.min(maxBox.w, maxBox.h * ratio);
    const h = w / ratio;
    const picture = pictureItem(cover, { x: sideBySide ? 160 + (560 - w) / 2 : (W - w) / 2, w, h }, {
      index,
      radius: 14,
      delay: 0,
      gapAfter: 64,
      float: true,
    });
    if (!sideBySide) return stack([picture, ...details], { y: 220, h: 1480 });
    const left = stack([picture], { y: 140, h: 800 });
    const right = stack(details, { y: 140, h: 800 });
    return (t: number) => {
      left(t);
      right(t);
    };
  }

  const scenes = spec.scenes.map((scene, i) =>
    scene.kind === "cta" ? ctaScene(scene, i) : messageScene(scene, i, inputs.images[i])
  );

  // --- Progress: one segment per scene, like stories.
  function drawProgress(T: number) {
    const gap = 12, height = 8, y = vertical ? 72 : 48;
    const count = spec.scenes.length;
    const width = (W - margin * 2 - gap * (count - 1)) / count;
    time.starts.forEach((start, i) => {
      const x = margin + i * (width + gap);
      ctx.fillStyle = palette.track;
      roundRectPath(ctx, { x, y, w: width, h: height }, height / 2);
      ctx.fill();
      const filled = clamp((T - start) / time.durations[i]) * width;
      if (filled <= 0) return;
      ctx.fillStyle = palette.accent;
      roundRectPath(ctx, { x, y, w: Math.max(height, filled), h: height }, height / 2);
      ctx.fill();
    });
  }

  function sceneAt(T: number): number {
    for (let i = time.starts.length - 1; i >= 0; i--) if (T >= time.starts[i]) return i;
    return 0;
  }

  /** Draws the frame at T seconds. */
  return function paint(T: number) {
    ctx.globalAlpha = 1;
    drawBackground(T);
    const i = sceneAt(T);
    const t = T - time.starts[i];
    const last = i === spec.scenes.length - 1;
    const leaving = last ? 0 : easeInOut(progress(t, time.durations[i] - EXIT_SECONDS, EXIT_SECONDS));
    ctx.save();
    ctx.globalAlpha = 1 - leaving;
    ctx.translate(0, -40 * leaving);
    scenes[i](t);
    ctx.restore();
    ctx.globalAlpha = 1;
    drawProgress(T);
  };
}

/** The moment shown before the video plays: the hook, fully written. */
export function posterTime(spec: RenderSpec): number {
  const first = spec.scenes[0].durationMs / 1000;
  return Math.min(first - EXIT_SECONDS - 0.05, 2.4);
}
