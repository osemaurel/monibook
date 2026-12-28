import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { inventedMetrics } from "../_shared/market/analysis.ts";
import { AdAnalysisInput } from "../_shared/jobs/inputs.ts";
import { JOB_KINDS } from "../_shared/jobs/registry.ts";
import { runJob } from "../_shared/jobs/runner.ts";
import type { ClaimedJob } from "../_shared/jobs/types.ts";
import { createServices } from "../_shared/services/index.ts";
import type { Services } from "../_shared/services/index.ts";
import type { StructuredTextRequest } from "../_shared/services/text/index.ts";
import {
  dataAccess,
  fakeJobStore,
  memoryEbookStore,
  memoryFiles,
  memoryProjects,
  PROJECT,
  sampleEbook,
  sampleProject,
  USER,
} from "./fakes.ts";
import { memoryMarket, recordingFetcher } from "./market-fakes.ts";

const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
const UPLOAD = `${USER}/${PROJECT}/competition/uploads/capture.png`;

function spyServices(reportOverride?: Record<string, unknown>) {
  const base = createServices({ text: "simulation", image: "simulation", ads: "simulation" });
  const requests: (StructuredTextRequest & { images?: { data: Uint8Array; mimeType: string }[] })[] = [];
  const services: Services = {
    ...base,
    text: {
      ...base.text,
      async generateJson(request, schema) {
        requests.push(request as never);
        const result = await base.text.generateJson(request, schema);
        return (reportOverride ? { ...result as object, ...reportOverride } : result) as never;
      },
    },
  };
  return { services, requests };
}

async function analyse(
  input: unknown,
  options: { reportOverride?: Record<string, unknown>; market?: ReturnType<typeof memoryMarket> } = {},
) {
  const files = memoryFiles();
  files.files.set(UPLOAD, { data: PNG, mimeType: "image/png" });
  const market = options.market ?? memoryMarket();
  const { services, requests } = spyServices(options.reportOverride);
  const store = fakeJobStore();
  const job: ClaimedJob = {
    id: crypto.randomUUID(),
    user_id: USER,
    project_id: PROJECT,
    kind: "ad_analysis",
    input,
    attempts: 1,
  };
  const outcome = await runJob(job, {
    store,
    services,
    data: dataAccess(
      memoryEbookStore(sampleEbook()),
      files,
      memoryProjects(sampleProject()),
      market,
      recordingFetcher(),
    ),
    kinds: JOB_KINDS,
    sleep: () => Promise.resolve(),
    now: () => Date.now(),
    log: () => {},
  });
  return { outcome, recorded: store.recorded, market, requests, job };
}

Deno.test("analysis of a screenshot: the image itself goes to the model, the report is saved", async () => {
  const { outcome, market, requests, job } = await analyse({
    source: "upload",
    path: UPLOAD,
    note: "Concurrent direct",
  });
  assertEquals(outcome, "completed");
  assertEquals(requests[0].images?.length, 1);
  assertEquals(requests[0].images?.[0].mimeType, "image/png");
  assertStringIncludes(requests[0].prompt, "Créative : 1 image(s) jointe(s)");
  assertStringIncludes(requests[0].prompt, "Dates de diffusion inconnues");
  assertStringIncludes(requests[0].prompt, "Précision de l'auteur : Concurrent direct");
  assertStringIncludes(
    requests[0].prompt,
    "Promesse : Cuisinez sain en 15 minutes par jour",
    "the author's project frames the positioning",
  );
  assertStringIncludes(requests[0].instructions!, "n'inventez jamais de dépenses");

  const saved = market.analyses[0];
  assertEquals(saved.job_id, job.id);
  assertEquals(saved.source_kind, "upload");
  assertEquals(saved.creative_bucket, "assets");
  assertEquals(saved.creative_path, UPLOAD);
  assertEquals(saved.duration_days, null);
  assertEquals(saved.report.profitability_hypothesis, null, "no dates, no profitability hypothesis");
  for (
    const key of [
      "product",
      "audience",
      "angle",
      "promise_structure",
      "trigger",
      "strengths",
      "weaknesses",
      "positioning",
      "untapped_angles",
    ]
  ) {
    assert(saved.report[key], `report has ${key}`);
  }
});

Deno.test("analysis of a pasted link: the ad joins our base, its creative is copied and sent to the model", async () => {
  const { outcome, market, requests } = await analyse({
    source: "link",
    url: "https://www.facebook.com/ads/library/?active_status=all&id=1037130442034659",
  });
  assertEquals(outcome, "completed");
  assertEquals(market.ads.length, 1);
  assertEquals(market.ads[0].source_ref, "1037130442034659");
  assert(market.ads[0].creatives.length > 0, "creative copied into our storage");
  assert((requests[0].images?.length ?? 0) >= 1, "the creative is sent, not only the text");
  assertEquals(requests[0].images![0].mimeType, "image/png");
  const saved = market.analyses[0];
  assertEquals(saved.creative_bucket, "ad-creatives");
  assert(saved.duration_days! >= 1);
  assertStringIncludes(requests[0].prompt, `Durée de diffusion : ${saved.duration_days} jours, du `);
  assertStringIncludes(requests[0].prompt, "pas jusqu'à aujourd'hui");
  assertStringIncludes(String(saved.report.profitability_hypothesis), "Hypothèse : ");
});

Deno.test("analysis: dates come from the start and end of delivery, the status is stated as observed", async () => {
  const market = memoryMarket();
  const ad = await market.saveAd({
    source: "simulation",
    source_ref: "stored-1",
    advertiser_name: "Coach Kouamé",
    advertiser_ref: null,
    body: "Formation complète",
    title: null,
    cta_text: null,
    landing_url: null,
    source_url: null,
    platforms: ["facebook"],
    media: "image",
    variants: 2,
    started_on: "2026-10-01",
    last_shown_on: "2026-10-30",
    last_seen_active_at: "2026-10-30T09:00:00.000Z",
    stopped: false,
    country: "CI",
    market: "fr_africa",
    kind: "digital",
    keywords: [],
    last_checked_at: "2026-10-30T09:00:00.000Z",
  });
  const { requests } = await analyse({ source: "stored", ad_id: ad.id }, { market });
  assertStringIncludes(requests[0].prompt, "Durée de diffusion : 30 jours, du 01/10/2026 au 30/10/2026");
  assertStringIncludes(requests[0].prompt, "Vue active le 30/10/2026");
  assertFalse(requests[0].prompt.includes("est active"), "never « active » without knowing");
  assertStringIncludes(requests[0].prompt, "non disponible", "no copied creative: said explicitly");
});

Deno.test("analysis: invented spend, ROAS or conversion figures are refused and the report is redone", async () => {
  const { recorded, market } = await analyse(
    { source: "upload", path: UPLOAD },
    { reportOverride: { strengths: ["Un ROAS de 3,2 grâce à une offre claire.", "Visuel lisible."] } },
  );
  assertEquals(recorded.failed?.code, "generation_failed");
  assertEquals(recorded.failed?.retryable, true);
  assertEquals(market.analyses.length, 0);

  assertEquals(
    inventedMetrics({ positioning: "Avec un taux de conversion de 4 %, il domine." } as never).length,
    1,
  );
  assertEquals(
    inventedMetrics({ positioning: "Nous ne connaissons ni son budget publicitaire ni son ROAS." } as never),
    [],
  );
  assertEquals(inventedMetrics({ positioning: "Prix affiché : 5 000 FCFA, accessible." } as never), []);
});

Deno.test("analysis: a profitability guess is always worded as a hypothesis", async () => {
  const { market } = await analyse(
    { source: "link", url: "1037130442034659" },
    {
      reportOverride: { profitability_hypothesis: "Une diffusion aussi longue suggère une offre rentable." },
    },
  );
  assertEquals(
    market.analyses[0].report.profitability_hypothesis,
    "Hypothèse : Une diffusion aussi longue suggère une offre rentable.",
  );
});

Deno.test("analysis: foreign screenshots and links without an ad are refused without retry", async () => {
  const foreign = await analyse({
    source: "upload",
    path: `${crypto.randomUUID()}/${PROJECT}/competition/uploads/x.png`,
  });
  assertEquals([foreign.recorded.failed?.code, foreign.recorded.failed?.retryable], ["invalid_input", false]);
  const notAnAd = await analyse({ source: "link", url: "https://www.exemple.com/page" });
  assertEquals([notAnAd.recorded.failed?.code, notAnAd.recorded.failed?.retryable], ["ad_not_found", false]);
  assertStringIncludes(notAnAd.recorded.failed!.message, "capture d'écran");
  assertFalse(AdAnalysisInput.safeParse({ source: "upload", path: "../../etc/passwd" }).success);
  assertFalse(AdAnalysisInput.safeParse({ source: "stored", ad_id: "1" }).success);
});
