import access320 from "@/assets/illustrations/acces-320.webp";
import access640 from "@/assets/illustrations/acces-640.webp";
import activity320 from "@/assets/illustrations/activite-320.webp";
import activity640 from "@/assets/illustrations/activite-640.webp";
import competition480 from "@/assets/illustrations/concurrence-480.webp";
import competition960 from "@/assets/illustrations/concurrence-960.webp";
import credits320 from "@/assets/illustrations/credits-320.webp";
import credits640 from "@/assets/illustrations/credits-640.webp";
import ebook480 from "@/assets/illustrations/ebook-480.webp";
import ebook960 from "@/assets/illustrations/ebook-960.webp";
import niches320 from "@/assets/illustrations/niches-320.webp";
import niches640 from "@/assets/illustrations/niches-640.webp";
import notifications320 from "@/assets/illustrations/notifications-320.webp";
import notifications640 from "@/assets/illustrations/notifications-640.webp";
import projects320 from "@/assets/illustrations/projets-320.webp";
import projects640 from "@/assets/illustrations/projets-640.webp";
import support320 from "@/assets/illustrations/support-320.webp";
import support640 from "@/assets/illustrations/support-640.webp";
import copy480 from "@/assets/illustrations/textes-480.webp";
import copy960 from "@/assets/illustrations/textes-960.webp";
import videos480 from "@/assets/illustrations/videos-480.webp";
import videos960 from "@/assets/illustrations/videos-960.webp";
import visuals480 from "@/assets/illustrations/visuels-480.webp";
import visuals960 from "@/assets/illustrations/visuels-960.webp";

/**
 * The interface's pictures: objects floating on light grey, our blue as the accent, no text and no
 * logo. Light WebP files (a few kilobytes) in two widths, so a phone only fetches what its screen
 * needs. Cards use the 16:9 ones; the project's module panels use wide 21:9 ones.
 */
export interface IllustrationImage {
  src: string;
  srcSet: string;
  width: number;
  height: number;
}

function standard(small: string, large: string): IllustrationImage {
  return { src: large, srcSet: `${small} 320w, ${large} 640w`, width: 640, height: 360 };
}

function wide(small: string, large: string): IllustrationImage {
  return { src: large, srcSet: `${small} 480w, ${large} 960w`, width: 960, height: 411 };
}

export const ILLUSTRATIONS = {
  projects: standard(projects320, projects640),
  activity: standard(activity320, activity640),
  niches: standard(niches320, niches640),
  credits: standard(credits320, credits640),
  support: standard(support320, support640),
  notifications: standard(notifications320, notifications640),
  access: standard(access320, access640),
  ebook: wide(ebook480, ebook960),
  visuals: wide(visuals480, visuals960),
  videos: wide(videos480, videos960),
  copy: wide(copy480, copy960),
  competition: wide(competition480, competition960),
} satisfies Record<string, IllustrationImage>;
