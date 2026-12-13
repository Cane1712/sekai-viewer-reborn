import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  getCharacter3DsByRegionBatch: vi.fn(),
  getGameCharactersByRegionById: vi.fn(),
  getVirtualLivesByRegionByIdSetlists: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => sdk);
vi.mock("#lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master-api.test",
  getInternalRemoteAssetBaseUrl: () => "https://assets.test"
}));
const timeline = vi.hoisted(() => ({ normalizeVirtualLiveTimeline: vi.fn() }));
vi.mock("#lib/server/virtual-live-timeline.js", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  normalizeVirtualLiveTimeline: timeline.normalizeVirtualLiveTimeline
}));
vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));

import { setPageCache } from "#lib/test/page-cache-env.js";
import { GET } from "./+server";

const callGet = (
  region: string,
  id: string,
  setlistId: string,
  fetch = vi.fn(),
  locals: App.Locals = {}
) =>
  GET({
    params: { region, id, setlistId },
    fetch,
    route: { id: "/virtual-live/[region]/[id]/timeline/[setlistId]" },
    url: new URL(`https://example.test/virtual-live/${region}/${id}/timeline/${setlistId}`),
    locals
  } as unknown as Parameters<typeof GET>[0]);

const mockSetlist = (virtualLiveSetlistType: string) =>
  sdk.getVirtualLivesByRegionByIdSetlists.mockResolvedValue({
    data: { items: [{ id: 3, virtualLiveSetlistType, assetbundleName: "mc_5th_vlmessage_11" }] }
  });

// An asset fetch that only settles when its abort signal fires.
const hangingFetch = () =>
  vi.fn(
    (_url: string, init: { signal: AbortSignal }) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError"))
        );
      })
  );

describe("virtual live timeline endpoint", () => {
  beforeEach(() => {
    sdk.getVirtualLivesByRegionByIdSetlists.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("looks up the setlist for canonical ids", async () => {
    sdk.getVirtualLivesByRegionByIdSetlists.mockRejectedValue(new Error("stop after the lookup"));

    await expect(callGet("jp", "12", "3")).rejects.toThrow("stop after the lookup");
    expect(sdk.getVirtualLivesByRegionByIdSetlists).toHaveBeenCalledWith(
      expect.objectContaining({ path: { region: "jp", id: "12" } })
    );
  });

  it.each([
    ["a zero id", "0", "3"],
    ["a text id", "abc", "3"],
    ["a hexadecimal id", "0x10", "3"],
    ["an exponent id", "1e2", "3"],
    ["an id with a leading zero", "012", "3"],
    ["an id with a leading space", " 1", "3"],
    ["a very large id", "99999999999999999999", "3"],
    ["a zero setlist id", "12", "0"],
    ["a hexadecimal setlist id", "12", "0x10"],
    ["an exponent setlist id", "12", "1e2"],
    ["a setlist id with a leading zero", "12", "03"],
    ["a setlist id with a trailing space", "12", "3 "]
  ])("answers 400 for %s without calling the master API", async (_label, id, setlistId) => {
    await expect(callGet("jp", id, setlistId)).rejects.toMatchObject({ status: 400 });
    expect(sdk.getVirtualLivesByRegionByIdSetlists).not.toHaveBeenCalled();
  });

  it("answers 400 for an unsupported region", async () => {
    await expect(callGet("xx", "12", "3")).rejects.toMatchObject({ status: 400 });
    expect(sdk.getVirtualLivesByRegionByIdSetlists).not.toHaveBeenCalled();
  });

  it.each([
    ["mc", "virtual_live/mc/scenario/mc_5th_vlmessage_11/mc_5th_vlmessage_11.asset"],
    ["mc_timeline", "virtual_live/mc/timeline/mc_5th_vlmessage_11/mc_5th_vlmessage_11.playable"],
    ["virtual_message", "virtual_live/mc/timeline/mc_5th_vlmessage_11/mc_5th_vlmessage_11.playable"]
  ])("loads the %s timeline asset", async (type, assetPath) => {
    mockSetlist(type);
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));

    await expect(callGet("jp", "410", "3", fetch)).rejects.toMatchObject({ status: 404 });
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      `https://assets.test/sekai-jp-assets/${assetPath}`,
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("answers 404 for a step type without a timeline", async () => {
    mockSetlist("music");
    const fetch = vi.fn();

    await expect(callGet("jp", "410", "3", fetch)).rejects.toMatchObject({ status: 404 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("waits 30 seconds for the timeline asset before answering 504", async () => {
    vi.useFakeTimers();
    mockSetlist("virtual_message");
    const fetch = hangingFetch();
    const result = Promise.resolve(callGet("jp", "410", "3", fetch));
    const settled = vi.fn();
    result.then(settled, settled);

    await vi.advanceTimersByTimeAsync(29_999);
    expect(settled).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await expect(result).rejects.toMatchObject({
      status: 504,
      body: { message: "Timeline request timed out" }
    });
  });
});

describe("virtual live timeline cache headers", () => {
  const event = { type: "talk", character3dId: 7, targetCharacter3dId: null, attributes: {} };
  const document = {
    schemaVersion: 1,
    characters: [{ name: "Miku", character3dId: 7, gameCharacterId: null, unit: null }],
    events: [event]
  };
  const assetFetch = () => vi.fn().mockResolvedValue(Response.json({}));

  beforeEach(() => {
    sdk.getVirtualLivesByRegionByIdSetlists.mockReset();
    mockSetlist("virtual_message");
    timeline.normalizeVirtualLiveTimeline.mockReturnValue(document);
    sdk.getCharacter3DsByRegionBatch.mockResolvedValue({
      data: { items: [{ id: 7, gameCharacterId: 21, unit: "piapro", name: "Miku" }] }
    });
    sdk.getGameCharactersByRegionById.mockResolvedValue({
      data: { id: 21, firstName: "Hatsune", givenName: "Miku" }
    });
  });

  afterEach(() => {
    setPageCache("");
  });

  it("keeps its long-lived header with the switch off", async () => {
    const response = await callGet("jp", "410", "3", assetFetch(), { pageCacheEligible: false });

    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
  });

  it("lets the edge keep a timeline with every name with the switch on", async () => {
    setPageCache("true");
    const locals: App.Locals = { pageCacheEligible: true };

    const response = await callGet("jp", "410", "3", assetFetch(), locals);

    expect(response.headers.get("cache-control")).toBe("public, max-age=0");
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(
      "max-age=300, stale-while-revalidate=604800"
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(locals.pageCache).toBeUndefined();
    await expect(response.json()).resolves.toMatchObject({
      events: [{ gameCharacterId: 21, displayName: "Hatsune Miku" }]
    });
  });

  it.each([
    [
      "the character batch fails",
      () => sdk.getCharacter3DsByRegionBatch.mockResolvedValue({ error: {} })
    ],
    [
      "the character batch throws",
      () => sdk.getCharacter3DsByRegionBatch.mockRejectedValue(new Error("down"))
    ],
    [
      "the character batch times out",
      () =>
        sdk.getCharacter3DsByRegionBatch.mockRejectedValue(
          new DOMException("aborted", "AbortError")
        )
    ],
    [
      "a localized name fails",
      () => sdk.getGameCharactersByRegionById.mockRejectedValue(new Error("down"))
    ]
  ])("keeps the timeline out of the cache when %s", async (_name, fail) => {
    setPageCache("true");
    fail();
    const locals: App.Locals = { pageCacheEligible: true };

    const response = await callGet("jp", "410", "3", assetFetch(), locals);

    expect(response.status).toBe(200);
    expect(locals.pageCache).toBe("skip");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
