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

import { GET } from "./+server";

const callGet = (region: string, id: string, setlistId: string, fetch = vi.fn()) =>
  GET({ params: { region, id, setlistId }, fetch } as unknown as Parameters<typeof GET>[0]);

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
