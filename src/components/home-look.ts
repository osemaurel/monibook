import type { CSSProperties } from "react";

/*
 * The look of the public home page, for the full-screen pages that take it on (sign-in, new project):
 * its palette given to the shared components through their tokens, and its pastel glow.
 */

export const HOME_PALETTE = {
  "--background": "#ffffff",
  "--foreground": "#181229",
  "--muted-foreground": "#6E6573",
  "--border": "rgba(37, 23, 42, 0.1)",
  "--input": "rgba(37, 23, 42, 0.14)",
  "--ring": "#8E88F0",
  "--secondary": "#F7F1F0",
  "--muted": "#F7F1F0",
  "--brand-solid": "#181229",
  "--brand-solid-hover": "#2E2650",
  "--brand-solid-foreground": "#ffffff",
  "--brand-ink": "#181229",
  // These pages keep their own flat buttons and boxes, not the relief of the signed-in interface.
  "--brand-solid-sheen": "none",
  "--affordance-brand": "inset 0 0 0 1px #0000000f",
  "--affordance-brand-hover": "inset 0 0 0 1px #00000014, 0 1px 1px #00000014",
  "--affordance-raised": "0 0 0 1px #0000000f, 0 1px 2px -1px #00000014",
  "--affordance-raised-hover": "0 0 0 1px #00000017, 0 2px 4px -2px #0000001f",
  "--affordance-press": "0 0 0 1px #00000017, 0 1px 1px #0000000d",
  "--card-lift": "0 0 #0000",
  "--card-radius": "1rem",
} as CSSProperties;

/** The pastel glow of the home page hero: khaki, orange, lavender and blue on a warm white. */
export const HOME_GLOW = [
  "radial-gradient(60% 45% at 0% 100%, rgba(255,136,30,.55), rgba(255,136,30,0))",
  "radial-gradient(55% 40% at 100% 100%, rgba(158,150,255,.7), rgba(158,150,255,0))",
  "radial-gradient(50% 35% at 100% 0%, rgba(191,217,245,.85), rgba(191,217,245,0))",
  "radial-gradient(45% 35% at 0% 0%, rgba(216,203,134,.55), rgba(216,203,134,0))",
  "linear-gradient(180deg, #FFFFFF, #FBF6EF)",
].join(", ");
