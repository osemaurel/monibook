import activity320 from "@/assets/illustrations/activite-320.webp";
import activity640 from "@/assets/illustrations/activite-640.webp";
import credits320 from "@/assets/illustrations/credits-320.webp";
import credits640 from "@/assets/illustrations/credits-640.webp";
import niches320 from "@/assets/illustrations/niches-320.webp";
import niches640 from "@/assets/illustrations/niches-640.webp";
import projects320 from "@/assets/illustrations/projets-320.webp";
import projects640 from "@/assets/illustrations/projets-640.webp";

/**
 * The pictures of the home cards: objects floating on light grey, our blue as the accent. Light WebP
 * files (a few kilobytes), at 320 and 640 px wide so a phone only fetches what its screen needs.
 */
export interface Illustration {
  src: string;
  srcSet: string;
}

function pair(small: string, large: string): Illustration {
  return { src: large, srcSet: `${small} 320w, ${large} 640w` };
}

export const ILLUSTRATIONS = {
  projects: pair(projects320, projects640),
  activity: pair(activity320, activity640),
  niches: pair(niches320, niches640),
  credits: pair(credits320, credits640),
} satisfies Record<string, Illustration>;
