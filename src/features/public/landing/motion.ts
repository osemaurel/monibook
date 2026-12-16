import { type RefObject, useEffect } from "react";

/** Spring-like curve of the fade-up when a block enters the screen (890 ms). */
export const APPEAR_EASE =
  "linear(0, 0.0175, 0.0560, 0.1054, 0.1593, 0.2141, 0.2678, 0.3192, 0.3678, 0.4134, 0.4560, 0.4958, 0.5327, 0.5669, 0.5987, 0.6282, 0.6555, 0.6808, 0.7043, 0.7260, 0.7462, 0.7649, 0.7822, 0.7982, 0.8130, 0.8268, 0.8395, 0.8513, 0.8622, 0.8724, 0.8818, 0.8905, 0.8985, 0.9060, 0.9129, 0.9193, 0.9252, 0.9307, 0.9358, 0.9406, 0.9449, 0.9490, 0.9527, 0.9562, 0.9594, 0.9624, 0.9652, 0.9677, 0.9701, 0.9723, 0.9743, 0.9762, 0.9780, 0.9796, 0.9811, 0.9825, 0.9838, 0.9850, 0.9861, 0.9871, 0.9880, 0.9889, 0.9897, 0.9905, 0.9912, 0.9918, 0.9924, 0.9930, 0.9935, 0.9940, 0.9944, 0.9948, 0.9952, 0.9956, 0.9959, 0.9962, 0.9965, 0.9967, 0.9970, 0.9972, 0.9974, 0.9976, 0.9978, 0.9979, 0.9981, 0.9982, 0.9984, 0.9985, 0.9986, 1.0000)";

/** Curve of the letter-by-letter unblur of the big titles (1200 ms). */
export const LETTER_EASE =
  "linear(0, 0.0209, 0.0695, 0.1314, 0.1982, 0.2651, 0.3296, 0.3902, 0.4465, 0.4983, 0.5456, 0.5887, 0.6279, 0.6634, 0.6956, 0.7247, 0.7511, 0.7749, 0.7965, 0.816, 0.8337, 0.8496, 0.864, 0.8771, 0.8889, 0.8995, 0.9092, 0.9179, 0.9258, 0.9329, 0.9393, 0.9451, 0.9504, 0.9552, 0.9595, 0.9633, 0.9669, 0.97, 0.9729, 0.9755, 0.9779, 0.98, 0.9819, 0.9836, 0.9852, 0.9866, 0.9879, 0.9891, 0.9901, 0.9911, 0.9919, 0.9927, 0.9934, 0.994, 0.9946, 0.9951, 0.9956, 0.996, 0.9964, 0.9967, 0.9971, 0.9973, 0.9976, 0.9978, 0.998, 0.9982, 0.9984, 0.9985, 0.9987, 0.9988, 0.9989, 0.999, 0.9991, 0.9992, 0.9993, 0.9994, 0.9994, 0.9995, 0.9995, 0.9996, 0.9996, 0.9996, 0.9997, 0.9997, 0.9997, 0.9998, 0.9998, 0.9998, 0.9998, 0.9998, 0.9999, 0.9999, 0.9999, 0.9999, 0.9999, 0.9999, 0.9999, 0.9999, 0.9999, 0.9999, 0.9999, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1)";

export const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** True when the browser can run the entrance animations; otherwise everything is shown at once. */
const canAnimate = () => typeof Element !== "undefined" && "animate" in Element.prototype && !reducedMotion();

function play(el: HTMLElement) {
  if (el.dataset.done) return;
  el.dataset.done = "1";
  const animate = canAnimate();

  if (el.classList.contains("letters")) {
    el.querySelectorAll<HTMLElement>(".ln").forEach((ln) => {
      const delay = Number(ln.dataset.l) || 0;
      ln.querySelectorAll<HTMLElement>(".ch").forEach((ch) => {
        if (!animate) return ch.classList.add("in");
        ch.animate([{ filter: "blur(10px)", opacity: 0.001 }, { filter: "blur(0px)", opacity: 1 }], {
          duration: 1200, delay, easing: LETTER_EASE, fill: "both",
        }).finished.then(() => ch.classList.add("in")).catch(() => {});
      });
    });
    return;
  }
  if (!animate) return el.classList.add("in");
  if (el.classList.contains("fadein-slow")) {
    el.animate([{ opacity: 0.001 }, { opacity: 1 }], { duration: 3110, delay: 700, easing: APPEAR_EASE, fill: "both" });
    return;
  }
  const delay = Number(el.dataset.a) || 0;
  const duration = Number(el.dataset.dur) || 890;
  const opacity = Number.parseFloat(el.style.opacity || "1");
  const frames = "o" in el.dataset
    ? [{ opacity: 0.001 }, { opacity }]
    : [{ opacity: 0.001, transform: "translateY(30px)" }, { opacity, transform: "translateY(0px)" }];
  el.animate(frames, { duration, delay, easing: APPEAR_EASE, fill: "both" });
}

const SELECTOR = "[data-a], .letters, .fadein-slow";

/**
 * Plays each entrance animation of the page once, when its block first enters the screen.
 * Blocks rendered later (settings arriving, a tab opening) are picked up as they appear.
 */
export function useEntranceAnimations(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      node.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => play(el));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        play(entry.target as HTMLElement);
        io.unobserve(entry.target);
      }
    }, { threshold: 0 });
    const watch = (scope: ParentNode) => {
      scope.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
        if (!el.dataset.done) io.observe(el);
      });
    };
    watch(node);
    const mo = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((added) => {
          if (!(added instanceof HTMLElement)) return;
          if (added.matches(SELECTOR) && !added.dataset.done) io.observe(added);
          watch(added);
        });
      }
    });
    mo.observe(node, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [root]);
}

/** Calls `onResize` when the window width changes (not on mobile toolbar height changes) and once fonts are ready. */
export function useWidthChange(onResize: () => void) {
  useEffect(() => {
    let width = window.innerWidth;
    const handler = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      onResize();
    };
    window.addEventListener("resize", handler);
    let alive = true;
    document.fonts?.ready.then(() => alive && onResize()).catch(() => {});
    return () => {
      alive = false;
      window.removeEventListener("resize", handler);
    };
  }, [onResize]);
}
