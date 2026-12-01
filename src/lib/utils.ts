import { createCn } from "cn/config";

/**
 * Merges class names like tailwind-merge, aware of the design scale: the text sizes (micro to stat),
 * the control heights, the card radius and the shadows. Without this, `text-caption` and
 * `text-muted-foreground` would be taken for two colours and one of them dropped.
 */
export const cn = createCn({
  extend: {
    theme: {
      text: ["micro", "caption", "body", "lead", "title", "stat"],
      spacing: ["control-xs", "control-sm", "control-md", "control-lg"],
      radius: ["card"],
      shadow: [
        "affordance-raised",
        "affordance-raised-hover",
        "affordance-press",
        "affordance-bordered",
        "affordance-bordered-hover",
        "affordance-bordered-press",
        "affordance-brand",
        "affordance-brand-hover",
        "control",
        "raised",
        "floating",
      ],
    },
  },
});
