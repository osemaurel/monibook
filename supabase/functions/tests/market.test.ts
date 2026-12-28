import { assert, assertEquals, assertExists, assertMatch, assertStringIncludes } from "@std/assert";
import { mergeAd } from "../_shared/market/ads.ts";
import { scoreNiche, trendsSignal } from "../_shared/market/scoring.ts";
import type { StoredAd } from "../_shared/market/types.ts";
import { runMarketWatch, SOURCE_PAUSE_HOURS, WATCH_BUDGET_MS } from "../_shared/market/watch.ts";
import { createAdsService } from "../_shared/services/ads/index.ts";
import type { AdRecord, AdsService, TrendsRequest } from "../_shared/services/ads/index.ts";
import { createMarketWatchHandler } from "../market-watch/handler.ts";
import { ServiceError } from "../_shared/services/types.ts";
import { memoryMarket, recordingFetcher, trendsSignalFixture } from "./market-fakes.ts";

const simulation = createAdsService("simulation");
const OBSERVED = "2026-11-29T10:00:00.000Z";

function record(overrides: Partial<AdRecord> = {}): AdRecord {
  return {
    ref: "123456789",
    advertiser: { name: "Atelier Awa", ref: "p1" },
    text: "Un texte",
    title: null,
    ctaText: null,
    creatives: [],
    media: "image",
    startedOn: "2026-10-01",
    lastShownOn: "2026-10-30",
    running: null,
    durationDays: 30,
    variants: null,
    platforms: ["facebook"],
    landingUrl: null,
    sourceUrl: null,
    ...overrides,
  };
}

function stored(overrides: Partial<StoredAd> = {}): StoredAd {
  return {
    id: crypto.randomUUID(),
    source: "simulation",
    source_ref: "123456789",
    advertiser_name: "Atelier Awa",
    advertiser_ref: "p1",
    body: "Un texte",
    title: null,
    cta_text: null,
    landing_url: null,
    source_url: null,
    platforms: ["facebook"],
    media: "image",
    variants: null,
    started_on: "2026-10-01",
    last_shown_on: "2026-10-20",
    last_seen_active_at: "2026-10-20T08:00:00.000Z",
    stopped: false,
    country: "CI",
    keywords: ["cuisine"],
    creatives: [],
    creatives_status: "copied",
    last_checked_at: "2026-10-20T08:00:00.000Z",
    ...overrides,
  };
}

const context = { source: "simulation", observedAt: OBSERVED, country: "CI", keyword: "Recettes Rapides " };

Deno.test("merge: an ad seen running gets « vue active le … », never a guessed status", () => {
  const seen = mergeAd(null, record({ running: true }), context);
  assertEquals(seen.last_seen_active_at, OBSERVED);
  assertEquals(seen.stopped, false);
  assertEquals(seen.keywords, ["recettes rapides"]);

  const stopped = mergeAd(stored(), record({ running: false, lastShownOn: "2026-10-30" }), context);
  assertEquals(stopped.stopped, true);
  assertEquals(
    stopped.last_seen_active_at,
    "2026-10-20T08:00:00.000Z",
    "the last time it was seen running is kept",
  );
  assertEquals(stopped.last_shown_on, "2026-10-30");
  assertEquals(stopped.keywords.sort(), ["cuisine", "recettes rapides"]);

  const unknown = mergeAd(stored(), record({ running: null, lastShownOn: "2026-10-05" }), {
    ...context,
    keyword: null,
  });
  assertEquals(unknown.stopped, false);
  assertEquals(unknown.last_seen_active_at, "2026-10-20T08:00:00.000Z", "no observation, no new status");
  assertEquals(unknown.last_shown_on, "2026-10-20", "the latest known day of delivery is kept");
});

Deno.test("score: always with its reasons; « à analyser » instead of a number when a source is missing", () => {
  const ads = {
    measured: true,
    total_ads: 40,
    long_running_ads: 9,
    long_running_advertisers: 5,
    long_running_days: 30,
    computed_at: OBSERVED,
  };
  const full = scoreNiche("CI", ads, trendsSignalFixture({ average: 40, change_pct: 20 }));
  assertEquals(full.score, 35 + 10 + 18);
  assertEquals(full.missing, []);
  assertEquals(full.reasons.length, 2);
  assertStringIncludes(full.reasons[0].text, "5 annonceurs différents");
  assertStringIncludes(full.reasons[0].text, "en Côte d'Ivoire");
  assertStringIncludes(full.reasons[0].text, "hypothèse");
  assertStringIncludes(full.reasons[1].text, "en hausse de 20 %");

  const noTrends = scoreNiche("SN", ads, null);
  assertEquals(noTrends.score, null);
  assertEquals(noTrends.missing, ["trends"]);
  assertStringIncludes(noTrends.reasons[1].text, "à analyser");
  assertStringIncludes(noTrends.reasons[1].text, "au Sénégal");

  const notCollected = scoreNiche("CI", { ...ads, measured: false }, trendsSignalFixture());
  assertEquals(notCollected.score, null);
  assertEquals(notCollected.reasons[0].points, null);

  const thin = scoreNiche(
    "CI",
    ads,
    trendsSignalFixture({ status: "insufficient", average: null, change_pct: null }),
  );
  assertEquals(thin.score, null);
  assertStringIncludes(thin.reasons[1].text, "trop peu de recherches");

  const none = scoreNiche(
    "CI",
    { ...ads, total_ads: 0, long_running_ads: 0, long_running_advertisers: 0 },
    trendsSignalFixture(),
  );
  assertEquals(none.reasons[0].points, 0, "zero measured ads is a real 0, not a missing source");
  assert(none.score !== null);
});

Deno.test("trends signal: averages the keywords, compares first and last quarter, flags thin data", () => {
  const points = Array.from(
    { length: 52 },
    (_, i) => ({ date: `w${i}`, values: { a: i < 13 ? 20 : 30, b: i < 13 ? 20 : 30 } }),
  );
  const signal = trendsSignal({ geo: "CI", points }, ["a", "b"], OBSERVED, "simulation");
  assertEquals(signal.status, "ok");
  assertEquals(signal.change_pct, 50);
  assertEquals(signal.geo, "CI");
  assertEquals(
    trendsSignal({ geo: "CI", points: points.slice(0, 5) }, ["a"], OBSERVED, "simulation").status,
    "insufficient",
  );
  const zeros = points.map((p) => ({ ...p, values: { a: 0 } }));
  assertEquals(
    trendsSignal({ geo: "CI", points: zeros }, ["a"], OBSERVED, "simulation").status,
    "insufficient",
  );
});

function spyAds(base: AdsService = simulation) {
  const trends: TrendsRequest[] = [];
  const service: AdsService = {
    get sourceKey() {
      return base.sourceKey;
    },
    search: (r) => base.search(r),
    findByRef: (ref, country) => base.findByRef(ref, country),
    refFromUrl: (url) => base.refFromUrl(url),
    searchTrends(request) {
      trends.push(request);
      return base.searchTrends(request);
    },
  };
  return { service, trends };
}

function watchStore() {
  return memoryMarket({
    keywords: [{
      id: "k1",
      keyword: "recettes rapides",
      country: "CI",
      last_collected_at: null,
      last_result_count: null,
      last_error: null,
    }],
    niches: [{
      id: "n1",
      name: "Cuisine express",
      market: "SN",
      keywords: ["recettes rapides"],
      trends_signal: null,
      trends_checked_at: null,
      ads_signal: null,
      score: null,
      score_reasons: [],
      missing_sources: [],
    }, {
      id: "n2",
      name: "Cuisine express Abidjan",
      market: "CI",
      keywords: ["Recettes rapides"],
      trends_signal: null,
      trends_checked_at: null,
      ads_signal: null,
      score: null,
      score_reasons: [],
      missing_sources: [],
    }],
  });
}

Deno.test("market watch: collects, deduplicates by the source's reference and copies creatives once", async () => {
  const store = watchStore();
  const fetcher = recordingFetcher();
  const { service, trends } = spyAds();
  const first = await runMarketWatch({
    store,
    ads: service,
    fetchCreative: fetcher,
    now: () => Date.now(),
    log: () => {},
  });

  assertEquals(first.stats.keywords_collected, 1);
  assertEquals(first.stats.ads_new, 24, "two pages of the source");
  assertEquals(store.ads.length, 24);
  assert(store.ads.every((a) => a.country === "CI" && a.keywords.includes("recettes rapides")));
  assert(store.ads.every((a) => a.creatives_status !== "pending"), "creatives copied in the same run");
  const images = store.ads.filter((a) => a.media === "image");
  assert(images.every((a) => a.creatives_status === "copied" && a.creatives[0].mime === "image/png"));
  const videos = store.ads.filter((a) => a.media === "video");
  assert(videos.every((a) => a.creatives_status === "partial" && a.creatives[0].kind === "video_preview"));
  assertEquals(store.runs[0].status, "done");
  assert(first.allDone);

  // Trends asked for each niche's own market, never France or the whole world.
  assertEquals(trends.map((t) => t.geo).sort(), ["CI", "SN"]);
  const ci = store.niches.find((n) => n.id === "n2")!;
  assert(ci.ads_signal?.measured, "the CI niche's keyword was collected in CI");
  assert(ci.score !== null && ci.score_reasons.length === 2);
  const sn = store.niches.find((n) => n.id === "n1")!;
  assertEquals(sn.ads_signal?.measured, false, "nothing collected in Senegal yet");
  assertEquals(sn.score, null);
  assertEquals(sn.missing_sources, ["ads"]);

  // A second collection updates the same rows and downloads nothing again.
  const downloads = fetcher.urls.length;
  store.config.run_requested_at = new Date(Date.now() + 1000).toISOString();
  const second = await runMarketWatch({
    store,
    ads: service,
    fetchCreative: fetcher,
    now: () => Date.now(),
    log: () => {},
  });
  assertEquals(second.stats.ads_new, 0);
  assertEquals(second.stats.ads_updated, 24);
  assertEquals(store.ads.length, 24);
  assertEquals(fetcher.urls.length, downloads, "copies are kept: no second download");
  assertEquals(store.runs[1].trigger, "admin");
});

Deno.test("market watch: reconciles stored ads without ever assuming they still run", async () => {
  const old = "2026-01-01T00:00:00.000Z";
  const store = memoryMarket({
    ads: [
      stored({ source_ref: "sim-CI-1-0", last_checked_at: old }),
      stored({
        source_ref: "unknown-ref",
        last_checked_at: old,
        last_seen_active_at: "2025-12-31T00:00:00.000Z",
      }),
    ],
  });
  const result = await runMarketWatch({
    store,
    ads: simulation,
    fetchCreative: recordingFetcher(),
    now: () => Date.now(),
    log: () => {},
  });
  assertEquals(result.stats.ads_rechecked, 2);
  const unknown = store.ads.find((a) => a.source_ref === "unknown-ref")!;
  assertEquals(unknown.last_seen_active_at, "2025-12-31T00:00:00.000Z", "not returned: status untouched");
  assert(unknown.last_checked_at > old);
  const known = store.ads.find((a) => a.source_ref === "sim-CI-1-0")!;
  assert(known.last_checked_at > old);
  assert(known.stopped || known.last_seen_active_at! > "2026-11-01", "the source's answer is recorded");
});

Deno.test("market watch: a missing key stops the run with a clear message", async () => {
  const store = watchStore();
  const result = await runMarketWatch({
    store,
    ads: createAdsService("searchapi"),
    fetchCreative: recordingFetcher(),
    now: () => Date.now(),
    log: () => {},
  });
  assertEquals(store.runs[0].status, "failed");
  assertStringIncludes(store.runs[0].error!, "clé absente ou refusée");
  assert(result.allDone);
  assertEquals(store.ads.length, 0);
});

Deno.test("market watch: a source that refuses more requests pauses the collection instead of retrying", async () => {
  const store = watchStore();
  let calls = 0;
  const refusing: AdsService = {
    sourceKey: "ad_library",
    search: () => {
      calls++;
      return Promise.reject(new ServiceError("rate_limited", true, "429"));
    },
    findByRef: () => Promise.reject(new ServiceError("rate_limited", true, "429")),
    refFromUrl: () => null,
    searchTrends: () => Promise.reject(new ServiceError("rate_limited", true, "429")),
  };
  const now = Date.parse("2026-12-28T15:45:00Z");
  const deps = { store, ads: refusing, fetchCreative: recordingFetcher(), now: () => now, log: () => {} };

  const first = await runMarketWatch(deps);
  assertEquals(store.runs[0].status, "failed");
  assertStringIncludes(store.runs[0].error!, "quota");
  assertEquals(store.keywords[0].last_error, null, "the keyword itself is not blamed");
  assertEquals(store.config.source_paused_until, new Date(now + SOURCE_PAUSE_HOURS * 3_600_000).toISOString());
  assert(first.allDone, "no other worker is asked for");

  // During the pause, a run does not even start.
  const second = await runMarketWatch(deps);
  assertEquals([second.runId, store.runs.length, calls], [null, 1, 1]);

  // An admin's « run now » goes through.
  store.config.run_requested_at = new Date(now).toISOString();
  await runMarketWatch(deps);
  assertEquals([store.runs.length, calls], [2, 2]);
});

Deno.test("market watch: hands over when the time budget is spent", async () => {
  const store = watchStore();
  store.keywords.push({
    id: "k2",
    keyword: "pâtisserie",
    country: "CI",
    last_collected_at: null,
    last_result_count: null,
    last_error: null,
  });
  let clock = 0;
  const result = await runMarketWatch({
    store,
    ads: simulation,
    fetchCreative: recordingFetcher(),
    now: () => (clock += WATCH_BUDGET_MS),
    log: () => {},
  });
  assertEquals(store.runs[0].status, "partial");
  assertEquals(result.allDone, false);
  assertExists(
    store.keywords.find((k) => k.last_collected_at === null),
    "the rest waits for the next worker",
  );
});

Deno.test("market watch: the data of one source never counts for another", async () => {
  const store = watchStore();
  const run = (ads: AdsService) =>
    runMarketWatch({ store, ads, fetchCreative: recordingFetcher(), now: () => Date.now(), log: () => {} });
  await run(simulation);
  const demo = store.niches.find((n) => n.id === "n2")!;
  assertEquals(demo.ads_signal?.total_ads, 24);
  assertEquals(store.currentSource, "simulation");

  // The real source is plugged in: everything is measured again, demonstration ads are ignored.
  const real: AdsService = {
    sourceKey: "ad_library",
    search: () => Promise.resolve({ ads: [], nextPageToken: null }),
    findByRef: () => Promise.resolve(null),
    refFromUrl: () => null,
    searchTrends: (request) => simulation.searchTrends(request),
  };
  const result = await run(real);
  assertEquals(result.stats.keywords_collected, 1, "collected again by the new source at once");
  assertEquals(store.currentSource, "ad_library");
  const niche = store.niches.find((n) => n.id === "n2")!;
  assertEquals(niche.ads_signal?.measured, true);
  assertEquals(niche.ads_signal?.total_ads, 0, "the 24 demonstration ads do not count");
  assertEquals(niche.trends_signal?.source, "ad_library", "trends measured again by the new source");
  assertEquals(store.niches.find((n) => n.id === "n1")!.trends_signal?.source, "ad_library");
  assertEquals(result.stats.ads_rechecked, 0, "demonstration ads are never looked up at the real source");
});

Deno.test("market-watch endpoint: secret required, one worker at a time, another one asked when work remains", async () => {
  const calls: string[] = [];
  let pending: Promise<unknown> = Promise.resolve();
  let lease = false;
  let finish: () => void = () => {};
  const running = new Promise<void>((resolve) => (finish = resolve));
  const handler = createMarketWatchHandler({
    verifySecret: (s) => Promise.resolve(s === "secret"),
    claim() {
      if (lease) return Promise.resolve(false);
      lease = true;
      return Promise.resolve(true);
    },
    run: () => running.then(() => ({ runId: "r", allDone: false, stats: {} as never })),
    release(allDone) {
      lease = false;
      calls.push(`release:${allDone}`);
      return Promise.resolve();
    },
    kick() {
      calls.push("kick");
      return Promise.resolve();
    },
    waitUntil: (work) => (pending = work),
    log: () => {},
  });
  const post = (secret: string) =>
    handler(
      new Request("http://x", { method: "POST", headers: { "x-job-runner-secret": secret }, body: "{}" }),
    );

  assertEquals((await post("wrong")).status, 401);
  const started = await post("secret");
  assertEquals(await started.json(), { started: true });
  assertEquals(await (await post("secret")).json(), { started: false }, "the lease is held");
  finish();
  await pending;
  assertEquals(calls, ["release:false", "kick"]);
});

Deno.test("simulation creatives are real PNG images a model can read", async () => {
  const { ads } = await simulation.search({ query: "x", country: "CI" });
  const image = ads.find((a) => a.media === "image")!;
  assertMatch(image.creatives[0].url, /^data:image\/png;base64,iVBORw0KGgo/);
});
