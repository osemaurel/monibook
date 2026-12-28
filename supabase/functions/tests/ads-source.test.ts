import { assert, assertEquals, assertRejects } from "@std/assert";
import { createAdsService, durationDays } from "../_shared/services/ads/index.ts";
import { createSearchApiAdapter } from "../_shared/services/ads/searchapi.ts";
import { ServiceError } from "../_shared/services/types.ts";

// Shaped on the documented responses of the source (ad library search and trends time series).
const LIBRARY_RESPONSE = {
  search_information: { total_results: 10644 },
  ads: [
    {
      ad_archive_id: "2063067314248831",
      is_active: true,
      page_id: "15087023444",
      snapshot: {
        page_id: "15087023444",
        page_name: "Nike",
        caption: "http://nike.com/",
        cta_text: "Shop now",
        cards: [{
          body: "Get the gear that's up for it all.",
          cta_type: "SHOP_NOW",
          link_url: "https://www.nike.com/gb/t/primary",
          title: "Nike Primary",
          cta_text: "Shop Now",
          original_image_url: "https://cdn.test/original.jpg",
          resized_image_url: "https://cdn.test/resized.jpg",
        }],
        body: { text: "Get the gear that's up for it all. Any time. Anywhere." },
        cta_type: "SHOP_NOW",
        display_format: "DPA",
        link_url: "https://www.nike.com/",
        images: [],
        title: "{{product.name}}",
        videos: [],
      },
      page_name: "Nike",
      end_date: "2026-08-06T07:00:00Z",
      publisher_platform: ["FACEBOOK", "INSTAGRAM"],
      start_date: "2026-06-22T07:00:00Z",
      ad_details_token: "eyJ...",
    },
    {
      ad_archive_id: "2271643146564524",
      page_id: "128566944148844",
      snapshot: {
        page_name: "KM Digital",
        body: { text: "{{product.brand}}" },
        cards: [{
          body: "Discover these incredible new luxury caravans",
          link_url: "https://www.spindlewood.co.uk/",
        }],
        display_format: "DCO",
        videos: [{
          video_sd_url: "https://cdn.test/video-sd.mp4",
          video_hd_url: "https://cdn.test/video-hd.mp4",
          video_preview_image_url: "https://cdn.test/preview.jpg",
        }],
      },
      is_active: false,
      page_name: "KM Digital",
      collation_count: 3,
      end_date: "2025-05-29T07:00:00Z",
      publisher_platform: ["FACEBOOK", "MESSENGER", "SOMETHING_NEW"],
      start_date: "2025-05-27T07:00:00Z",
    },
  ],
  pagination: { next_page_token: "AQHSK94lM1e985xt7XH" },
};

const TRENDS_RESPONSE = {
  interest_over_time: {
    averages: [{ query: "recettes", value: 58 }],
    timeline_data: [
      {
        date: "May 1 – 7, 2022",
        timestamp: "1651363200",
        values: [{ query: "recettes", value: "59", extracted_value: 59 }],
      },
      {
        date: "May 8 – 14, 2022",
        timestamp: "1651968000",
        values: [{ query: "recettes", value: "<1", extracted_value: 0 }],
      },
    ],
  },
};

function recordingFetch(response: unknown, status = 200) {
  const calls: { url: string; init: RequestInit; body: Record<string, string> }[] = [];
  const fake = (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init!, body: JSON.parse(String(init!.body)) });
    return Promise.resolve(new Response(JSON.stringify(response), { status }));
  };
  return { calls, fetch: fake as typeof fetch };
}

Deno.test("ad source: translated into Monibook's own ad model", async () => {
  const { calls, fetch } = recordingFetch(LIBRARY_RESPONSE);
  const adapter = createSearchApiAdapter({ apiKey: "test-key", fetch });
  const result = await adapter.search({ query: "cuisine rapide", country: "CI", status: "all" });

  assertEquals(calls[0].url, "https://www.searchapi.io/api/v1/search");
  assertEquals(calls[0].init.method, "POST");
  assertEquals((calls[0].init.headers as Record<string, string>).Authorization, "Bearer test-key");
  assertEquals(calls[0].body.engine, "meta_ad_library");
  assertEquals(calls[0].body.country, "CI");
  assertEquals(calls[0].body.active_status, "all");
  assert(!JSON.stringify(calls[0].body).includes("test-key"), "the key never travels in the body");
  assertEquals(result.nextPageToken, "AQHSK94lM1e985xt7XH");

  const [first, second] = result.ads;
  assertEquals(first.ref, "2063067314248831");
  assertEquals(first.advertiser, { name: "Nike", ref: "15087023444" });
  assertEquals(first.text, "Get the gear that's up for it all. Any time. Anywhere.");
  assertEquals(first.title, "Nike Primary", "placeholders of dynamic ads are not texts");
  assertEquals(first.startedOn, "2026-06-22");
  assertEquals(first.lastShownOn, "2026-08-06");
  assertEquals(first.durationDays, 46);
  assertEquals(first.running, true);
  assertEquals(first.platforms, ["facebook", "instagram"]);
  assertEquals(first.creatives, [{ kind: "image", url: "https://cdn.test/resized.jpg", previewUrl: null }]);
  assertEquals(first.landingUrl, "https://www.nike.com/");
  assertEquals(first.sourceUrl, "https://www.facebook.com/ads/library/?id=2063067314248831");

  assertEquals(second.text, "Discover these incredible new luxury caravans");
  assertEquals(second.media, "video");
  assertEquals(second.creatives[0], {
    kind: "video",
    url: "https://cdn.test/video-sd.mp4",
    previewUrl: "https://cdn.test/preview.jpg",
  });
  assertEquals(second.running, false);
  assertEquals(second.variants, 3);
  assertEquals(second.durationDays, 3);
  assertEquals(second.platforms, ["facebook", "messenger"]);
});

Deno.test("ad source: a pasted link or library ID gives the reference; other links do not", () => {
  const adapter = createSearchApiAdapter({ apiKey: "k" });
  assertEquals(
    adapter.refFromUrl("https://www.facebook.com/ads/library/?active_status=all&id=1037130442034659"),
    "1037130442034659",
  );
  assertEquals(adapter.refFromUrl(" 1037130442034659 "), "1037130442034659");
  assertEquals(adapter.refFromUrl("https://www.exemple.com/?id=1037130442034659"), null);
  assertEquals(adapter.refFromUrl("https://www.facebook.com/ads/library/?id=abc"), null);
  assertEquals(adapter.refFromUrl("pas un lien"), null);
});

Deno.test("ad source: an ad is found again by its reference through the ordinary search", async () => {
  const { calls, fetch } = recordingFetch(LIBRARY_RESPONSE);
  const ad = await createSearchApiAdapter({ apiKey: "k", fetch }).findByRef("2271643146564524", null);
  assertEquals(calls[0].body.q, "2271643146564524");
  assertEquals(calls[0].body.country, "ALL");
  assertEquals(ad?.advertiser.name, "KM Digital");
});

Deno.test("trends: always asked for the targeted market, never a default region", async () => {
  const { calls, fetch } = recordingFetch(TRENDS_RESPONSE);
  const trends = await createSearchApiAdapter({ apiKey: "k", fetch }).searchTrends({
    keywords: ["recettes"],
    geo: "SN",
    period: "12m",
  });
  assertEquals(calls[0].body.engine, "google_trends");
  assertEquals(calls[0].body.data_type, "TIMESERIES");
  assertEquals(calls[0].body.geo, "SN");
  assertEquals(calls[0].body.time, "today 12-m");
  assertEquals(trends.geo, "SN");
  assertEquals(trends.points, [
    { date: "2022-05-01", values: { recettes: 59 } },
    { date: "2022-05-08", values: { recettes: 0 } },
  ]);

  // Through the service, a market is mandatory and must be a country code.
  const service = createAdsService("simulation");
  await assertRejects(() => service.searchTrends({ keywords: ["x"], geo: "" }), ServiceError);
  await assertRejects(() => service.searchTrends({ keywords: ["x"], geo: "France" }), ServiceError);
  assertEquals((await service.searchTrends({ keywords: ["x"], geo: "CI" })).geo, "CI");
});

Deno.test("trends: too few searches in the market is an empty answer, not a failure", async () => {
  const { fetch } = recordingFetch({ error: "Your search doesn't have enough data to show here" });
  const trends = await createSearchApiAdapter({ apiKey: "k", fetch }).searchTrends({
    keywords: ["retouche vêtement"],
    geo: "SN",
    period: "12m",
  });
  assertEquals(trends, { geo: "SN", points: [] });

  // Any other error of the source still fails.
  const other = recordingFetch({ error: "Something else went wrong" });
  await assertRejects(
    () =>
      createSearchApiAdapter({ apiKey: "k", fetch: other.fetch }).searchTrends({
        keywords: ["x"],
        geo: "SN",
        period: "12m",
      }),
    ServiceError,
  );
});

Deno.test("ad source: missing key, refused key and overload map to stable errors", async () => {
  const noKey = await assertRejects(
    () =>
      createSearchApiAdapter({ apiKey: "", fetch: recordingFetch({}).fetch }).search({
        query: "x",
        country: "CI",
        status: "all",
      }),
    ServiceError,
  );
  assertEquals([noKey.code, noKey.retryable], ["service_unavailable", false]);

  const refused = await assertRejects(
    () =>
      createSearchApiAdapter({ apiKey: "k", fetch: recordingFetch({ error: "Invalid API key" }, 401).fetch })
        .search({ query: "x", country: "CI", status: "all" }),
    ServiceError,
  );
  assertEquals([refused.code, refused.retryable], ["service_unavailable", false]);

  const busy = await assertRejects(
    () =>
      createSearchApiAdapter({ apiKey: "k", fetch: recordingFetch({}, 429).fetch }).search({
        query: "x",
        country: "CI",
        status: "all",
      }),
    ServiceError,
  );
  assertEquals([busy.code, busy.retryable], ["rate_limited", true]);

  const down = await assertRejects(
    () =>
      createSearchApiAdapter({ apiKey: "k", fetch: recordingFetch({}, 503).fetch }).search({
        query: "x",
        country: "CI",
        status: "all",
      }),
    ServiceError,
  );
  assertEquals([down.code, down.retryable], ["service_unavailable", true]);
});

Deno.test("duration counts the days between the first and the last day of delivery", () => {
  assertEquals(durationDays("2026-10-01", "2026-10-30"), 30);
  assertEquals(durationDays("2026-10-01", "2026-10-01"), 1);
  assertEquals(durationDays("2026-10-01", null), null);
  assertEquals(durationDays("2026-10-30", "2026-10-01"), null);
});
