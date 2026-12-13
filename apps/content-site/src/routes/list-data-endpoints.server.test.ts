import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The paged list endpoints that have no test of their own, run through their real handlers.
const sdk = vi.hoisted(() => ({
  getCardsByRegionList: vi.fn(),
  getGachasByRegionList: vi.fn(),
  getVirtualLivesByRegionList: vi.fn()
}));
const lists = vi.hoisted(() => ({
  fetchCostumeListPage: vi.fn(),
  fetchStampListPage: vi.fn(),
  fetchMysekaiFixtureListPage: vi.fn(),
  fetchMysekaiSoundtrackListPage: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...sdk
}));
vi.mock("#lib/server/costumes.js", () => ({ fetchCostumeListPage: lists.fetchCostumeListPage }));
vi.mock("#lib/server/stamps.js", () => ({ fetchStampListPage: lists.fetchStampListPage }));
vi.mock("#lib/server/mysekai.js", () => ({
  fetchMysekaiFixtureListPage: lists.fetchMysekaiFixtureListPage,
  fetchMysekaiSoundtrackListPage: lists.fetchMysekaiSoundtrackListPage
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://master-api.test" }));
vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));

import { applyPageCache, EDGE_CACHE_CONTROL } from "#lib/server/page-cache.js";
import { setPageCache } from "#lib/test/page-cache-env.js";
import { GET as cards } from "./cards/[region]/data/+server";
import { GET as costumes } from "./costumes/[region]/data/+server";
import { GET as gachas } from "./gachas/[region]/data/+server";
import { GET as fixtures } from "./mysekai/fixtures/[region]/data/+server";
import { GET as soundtracks } from "./mysekai/soundtracks/[region]/data/+server";
import { GET as stamps } from "./stamps/[region]/data/+server";
import { GET as virtualLives } from "./virtual-lives/[region]/data/+server";

type Handler = (event: never) => Response | Promise<Response>;
type Upstream = { succeed: () => void; fail: () => void };

const apiPage = { items: [], pagination: { page: 1, page_size: 20, has_next: false } };
const listPage = { items: [], pagination: { page: 1, hasNext: false } };
const viaSdk = (mock: ReturnType<typeof vi.fn>): Upstream => ({
  succeed: () => mock.mockResolvedValue({ data: apiPage }),
  fail: () => mock.mockResolvedValue({ error: { status: 503 } })
});
const viaLoader = (mock: ReturnType<typeof vi.fn>): Upstream => ({
  succeed: () => mock.mockResolvedValue(listPage),
  fail: () => mock.mockRejectedValue(new Error("down"))
});

const endpoints: [string, Handler, Upstream, keyof typeof EDGE_CACHE_CONTROL][] = [
  ["/cards/[region]/data", cards, viaSdk(sdk.getCardsByRegionList), "catalogue"],
  ["/costumes/[region]/data", costumes, viaLoader(lists.fetchCostumeListPage), "catalogue"],
  ["/gachas/[region]/data", gachas, viaSdk(sdk.getGachasByRegionList), "live"],
  ["/virtual-lives/[region]/data", virtualLives, viaSdk(sdk.getVirtualLivesByRegionList), "live"],
  ["/stamps/[region]/data", stamps, viaLoader(lists.fetchStampListPage), "catalogue"],
  [
    "/mysekai/fixtures/[region]/data",
    fixtures,
    viaLoader(lists.fetchMysekaiFixtureListPage),
    "catalogue"
  ],
  [
    "/mysekai/soundtracks/[region]/data",
    soundtracks,
    viaLoader(lists.fetchMysekaiSoundtrackListPage),
    "catalogue"
  ]
];

/** Calls the handler as SvelteKit would, then applies `handle`'s header rule. */
const request = async (routeId: string, handler: Handler, region = "jp") => {
  const url = new URL(`https://example.test${routeId.replace("[region]", region)}`);
  const event = {
    params: { region },
    url,
    route: { id: routeId },
    request: new Request(url),
    locals: { pageCacheEligible: true },
    isDataRequest: false
  };
  return applyPageCache(event, await handler(event as never));
};

beforeEach(() => {
  setPageCache("true");
  for (const [, , upstream] of endpoints) upstream.succeed();
});

afterEach(() => {
  setPageCache("");
});

describe.each(endpoints)("%s", (routeId, handler, upstream, tier) => {
  it("lets the edge keep a successful page", async () => {
    const response = await request(routeId, handler);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=0");
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(EDGE_CACHE_CONTROL[tier]);
  });

  it("keeps an upstream failure out of every cache", async () => {
    upstream.fail();
    const response = await request(routeId, handler);
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
  });

  it("keeps an unsupported region out of every cache", async () => {
    const response = await request(routeId, handler, "xx");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("sends no cache header with the switch off", async () => {
    setPageCache("");
    const response = await request(routeId, handler);
    expect(response.status).toBe(200);
    expect(response.headers.has("cache-control")).toBe(false);
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
  });
});
