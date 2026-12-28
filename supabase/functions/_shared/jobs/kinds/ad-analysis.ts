import { copyCreatives, mergeAd } from "../../market/ads.ts";
import { AdReport, type AnalysedAd, analysisPrompt, checkedReport } from "../../market/analysis.ts";
import type { StoredAd } from "../../market/types.ts";
import { loadOwnedProject } from "../../projects/context.ts";
import { durationDays } from "../../services/ads/index.ts";
import type { BinaryFile } from "../../services/types.ts";
import { JobError } from "../errors.ts";
import { AdAnalysisInput } from "../inputs.ts";
import { defineJobKind, type JobContext } from "../types.ts";

const MAX_IMAGES = 4;
const MODEL_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

function fromStored(ad: StoredAd): AnalysedAd {
  return {
    advertiser: ad.advertiser_name,
    text: ad.body,
    title: ad.title,
    ctaText: ad.cta_text,
    platforms: ad.platforms,
    media: ad.media,
    variants: ad.variants,
    startedOn: ad.started_on,
    lastShownOn: ad.last_shown_on,
    stopped: ad.stopped,
    lastSeenActiveAt: ad.last_seen_active_at,
    durationDays: durationDays(ad.started_on, ad.last_shown_on),
  };
}

/** The ad behind a pasted link: looked up at the source, kept in our base, its creatives copied. */
async function resolveLink(ctx: JobContext, url: string): Promise<StoredAd> {
  const { ads } = ctx.services;
  const ref = ads.refFromUrl(url);
  if (!ref) throw new JobError("ad_not_found", false, "link without ad reference");
  const [existing] = await ctx.data.market.findAds(ads.sourceKey, [ref]);
  const record = await ads.findByRef(ref, existing?.country ?? null);
  if (!record) {
    if (existing) return existing;
    throw new JobError("ad_not_found", false, `ad ${ref} not returned by the source`);
  }
  const saved = await ctx.data.market.saveAd(
    mergeAd(existing ?? null, record, {
      source: ads.sourceKey,
      observedAt: new Date().toISOString(),
      country: existing?.country ?? null,
      keyword: null,
      // A pasted link is not a watch keyword's find: it stays out of the watch unless it already was in.
      market: existing?.market ?? null,
      kind: existing?.kind ?? null,
    }),
  );
  await copyCreatives(saved, record, {
    store: ctx.data.market,
    fetchCreative: ctx.data.fetchCreative,
    videoMaxMb: 0,
  });
  return (await ctx.data.market.getAd(saved.id)) ?? saved;
}

/** The stored creatives the model can look at: images, and the preview image of a video. */
async function creativeImages(
  ctx: JobContext,
  ad: StoredAd,
): Promise<{ images: BinaryFile[]; firstPath: string | null }> {
  const images: BinaryFile[] = [];
  let firstPath: string | null = null;
  for (const creative of ad.creatives) {
    if (creative.kind === "video" || images.length === MAX_IMAGES) continue;
    const file = await ctx.data.market.downloadCreative(creative.path);
    if (file && MODEL_IMAGE_TYPES.has(file.mimeType)) {
      images.push(file);
      firstPath ??= creative.path;
    }
  }
  return { images, firstPath };
}

/**
 * Analysis of one ad, from a pasted link, a screenshot or an ad of our base. The creative itself is
 * sent to the model with the text; the dates are stated as facts; the report is saved in ad_analyses.
 */
export const adAnalysis = defineJobKind({
  input: AdAnalysisInput,
  async run(input, ctx) {
    const project = await loadOwnedProject(ctx);
    await ctx.progress(10, "Récupération de la publicité");

    let ad: StoredAd | null = null;
    let images: BinaryFile[] = [];
    let creative: { bucket: "assets" | "ad-creatives"; path: string } | null = null;

    if (input.source === "upload") {
      if (!input.path.startsWith(`${ctx.userId}/${ctx.projectId}/competition/uploads/`)) {
        throw new JobError("invalid_input", false, "screenshot outside the project");
      }
      const file = await ctx.data.files.download(input.path);
      if (!file || !MODEL_IMAGE_TYPES.has(file.mimeType)) {
        throw new JobError("invalid_input", false, "screenshot not readable");
      }
      images = [file];
      creative = { bucket: "assets", path: input.path };
    } else {
      ad = input.source === "stored"
        ? await ctx.data.market.getAd(input.ad_id)
        : await resolveLink(ctx, input.url);
      if (!ad) throw new JobError("ad_not_found", false, "ad not in the base");
      const found = await creativeImages(ctx, ad);
      images = found.images;
      if (found.firstPath) creative = { bucket: "ad-creatives", path: found.firstPath };
    }

    const analysed: AnalysedAd = ad ? fromStored(ad) : {
      advertiser: null,
      text: null,
      title: null,
      ctaText: null,
      platforms: [],
      media: null,
      variants: null,
      startedOn: null,
      lastShownOn: null,
      stopped: null,
      lastSeenActiveAt: null,
      durationDays: null,
    };

    await ctx.progress(35, images.length > 0 ? "Lecture de la créative et du texte" : "Lecture du texte");
    const raw = await ctx.services.text.generateJson(
      { ...analysisPrompt({ project, ad: analysed, note: input.note, imageCount: images.length }), images },
      AdReport,
    );
    const report = checkedReport(raw, analysed.durationDays !== null);

    await ctx.progress(90, "Enregistrement du rapport");
    const analysisId = await ctx.data.market.saveAnalysis({
      user_id: ctx.userId,
      project_id: ctx.projectId,
      job_id: ctx.jobId,
      source_kind: input.source,
      ad_id: ad?.id ?? null,
      source_url: input.source === "link" ? input.url : ad?.source_url ?? null,
      creative_bucket: creative?.bucket ?? null,
      creative_path: creative?.path ?? null,
      advertiser_name: analysed.advertiser,
      started_on: analysed.startedOn,
      last_shown_on: analysed.lastShownOn,
      stopped: ad ? analysed.stopped : null,
      last_seen_active_at: analysed.lastSeenActiveAt,
      duration_days: analysed.durationDays,
      report,
    });
    return {
      output: { analysis_id: analysisId, advertiser: analysed.advertiser, images_sent: images.length },
    };
  },
});
