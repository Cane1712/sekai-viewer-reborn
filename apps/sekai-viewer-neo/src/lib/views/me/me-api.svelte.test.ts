// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MeCard } from "./me-data.js";

vi.mock("#lib/prefs/view-url.js", () => ({ viewHref: (href: string) => href }));

const card = (id: number): MeCard => ({
  id,
  prefix: `Card ${id}`,
  assetBundleName: null,
  attr: null,
  rarity: null,
  characterId: null,
  releaseAt: null,
  skillKind: null
});

const reply = (body: unknown, ok = true, status = 200): Response =>
  ({ ok, status, json: () => Promise.resolve(body) }) as unknown as Response;

const fetchMock = vi.fn();

const fresh = async () => {
  vi.resetModules();
  return await import("./me-api.svelte.js");
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("loadCardIndex", () => {
  it("fetches a region once and shares the answer", async () => {
    const api = await fresh();
    fetchMock.mockResolvedValue(reply([card(1)]));
    const [a, b] = await Promise.all([api.loadCardIndex("jp"), api.loadCardIndex("jp")]);
    expect(a).toEqual([card(1)]);
    expect(b).toBe(a);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/me/jp/cards", {
      headers: { accept: "application/json" }
    });
    await api.loadCardIndex("en");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/me/en/cards");
  });

  it("forgets a failed fetch so the next call tries again", async () => {
    const api = await fresh();
    fetchMock.mockResolvedValueOnce(reply(null, false, 503));
    await expect(api.loadCardIndex("jp")).rejects.toThrow("503");
    await Promise.resolve();
    fetchMock.mockResolvedValueOnce(reply([card(2)]));
    await expect(api.loadCardIndex("jp")).resolves.toEqual([card(2)]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("loadCompare and loadSongTitles", () => {
  it("ask for nothing when there is nothing to show", async () => {
    const api = await fresh();
    expect(await api.loadCompare("jp", [])).toEqual([]);
    expect(await api.loadSongTitles("jp", [])).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("send the ids; song ids are sorted for a stable address", async () => {
    const api = await fresh();
    fetchMock.mockResolvedValue(reply([]));
    await api.loadCompare("jp", [3, 1, 2]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/me/jp/compare?ids=3,1,2");
    await api.loadSongTitles("tw", [10, 2, 33]);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/me/tw/songs?ids=2,10,33");
  });

  it("fail with the status", async () => {
    const api = await fresh();
    fetchMock.mockResolvedValue(reply(null, false, 404));
    await expect(api.loadCompare("jp", [1])).rejects.toThrow("404");
  });
});

describe("loadWanted", () => {
  it("answers at once with no cards", async () => {
    const api = await fresh();
    expect(await api.loadWanted("jp", [])).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks once per region and list of cards, whatever the order of the ids", async () => {
    const api = await fresh();
    fetchMock.mockResolvedValue(reply([{ id: 1 }]));
    const first = await api.loadWanted("jp", [5, 1]);
    const second = await api.loadWanted("jp", [1, 5]);
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/me/jp/wanted?ids=1,5");
    await api.loadWanted("jp", [1]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("forgets a failed request", async () => {
    const api = await fresh();
    fetchMock.mockResolvedValueOnce(reply(null, false, 500));
    await expect(api.loadWanted("jp", [1])).rejects.toThrow("500");
    await Promise.resolve();
    fetchMock.mockResolvedValueOnce(reply([]));
    await expect(api.loadWanted("jp", [1])).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("useCardIndex", () => {
  type Index = ReturnType<Awaited<ReturnType<typeof fresh>>["useCardIndex"]>;

  const run = async (region: { current: string | null } | (() => string | null)) => {
    // A region function is built from the current modules: no reset, or it would not share them.
    const api = typeof region === "function" ? await import("./me-api.svelte.js") : await fresh();
    // Svelte comes after the reset too, so the component and the module share one runtime.
    const { flushSync, mount, unmount } = await import("svelte");
    let index: Index | undefined;
    // A component is a function of its anchor; this one only calls the hook.
    const host = (): void => {
      index = api.useCardIndex(typeof region === "function" ? region : () => region.current);
    };
    const component = mount(host as unknown as Parameters<typeof mount>[0], {
      target: document.body
    });
    flushSync();
    return { index: index as Index, unmount: () => void unmount(component) };
  };

  it("loads nothing while the region is null", async () => {
    const view = await run({ current: null });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(view.index.cards).toBeNull();
    expect(view.index.failed).toBe(false);
    expect(view.index.byId.size).toBe(0);
    view.unmount();
  });

  it("gives the region's cards and an index by id once they arrive", async () => {
    fetchMock.mockResolvedValue(reply([card(1), card(2)]));
    const view = await run({ current: "jp" });
    expect(view.index.cards).toBeNull();
    await vi.waitFor(() => expect(view.index.cards).not.toBeNull());
    expect(view.index.cards?.map((c) => c.id)).toEqual([1, 2]);
    expect(view.index.byId.get(2)?.prefix).toBe("Card 2");
    expect(view.index.failed).toBe(false);
    view.unmount();
  });

  it("flags a failure and shows no cards", async () => {
    fetchMock.mockResolvedValue(reply(null, false, 500));
    const view = await run({ current: "jp" });
    await vi.waitFor(() => expect(view.index.failed).toBe(true));
    expect(view.index.cards).toBeNull();
    view.unmount();
  });

  it("shows no cards of the old region after the region changes", async () => {
    vi.resetModules();
    const { SvelteMap } = await import("svelte/reactivity");
    const { flushSync } = await import("svelte");
    const region = new SvelteMap<string, string>([["now", "jp"]]);
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(reply(url.includes("/jp/") ? [card(1)] : [card(2)]))
    );
    const view = await run(() => region.get("now") ?? null);
    await vi.waitFor(() => expect(view.index.cards?.map((c) => c.id)).toEqual([1]));
    region.set("now", "en");
    flushSync();
    expect(view.index.cards).toBeNull();
    await vi.waitFor(() => expect(view.index.cards?.map((c) => c.id)).toEqual([2]));
    view.unmount();
  });

  it("ignores an answer that arrives after the component is gone", async () => {
    let finish: (r: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => (finish = resolve)));
    const view = await run({ current: "jp" });
    view.unmount();
    finish(reply([card(1)]));
    await Promise.resolve();
    expect(view.index.cards).toBeNull();
  });
});
