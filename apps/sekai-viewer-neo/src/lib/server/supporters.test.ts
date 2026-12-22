import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ SEKAI_API_BASE_URL: "https://api.test/api/" }));
const skipEdgeCache = vi.hoisted(() => vi.fn());
vi.mock("$app/env/private", () => env);
vi.mock("./page-cache.js", () => ({ skipEdgeCache }));

const fresh = async () => {
  vi.resetModules();
  return import("./supporters.js");
};
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const list = (name: string) =>
  answer({ status: "success", data: { members: [], tips: [{ name, sites: [] }] }, message: null });
const respond = (...answers: Response[]) => {
  const fetcher = vi.fn<(url: string) => Promise<Response>>();
  for (const each of answers) fetcher.mockResolvedValueOnce(each);
  return fetcher as typeof fetcher & typeof fetch;
};

const top = { name: "Miku", level: 4, sites: [], avatar: null };

beforeEach(() => {
  vi.useRealTimers();
  env.SEKAI_API_BASE_URL = "https://api.test/api/";
  skipEdgeCache.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("loadTopSupporters", () => {
  const tops = (name: string) =>
    answer({
      members: [
        { ...top, name },
        { ...top, level: 3 }
      ],
      tips: []
    });

  it("goes on without a first list that is late", async () => {
    const { loadTopSupporters } = await fresh();
    let late: (value: Response) => void = () => {};
    const fetcher = vi.fn(() => new Promise<Response>((resolve) => (late = resolve)));
    expect(await loadTopSupporters(fetcher)).toEqual([]);
    late(tops("Miku"));
    expect(await loadTopSupporters(fetcher)).toEqual([top]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("answers the last list at once while a new one is read", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { loadTopSupporters } = await fresh();
    let next: (value: Response) => void = () => {};
    const fetcher = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(tops("Miku"))
      .mockImplementationOnce(() => new Promise((resolve) => (next = resolve)));
    await loadTopSupporters(fetcher);
    vi.setSystemTime(Date.now() + 300_001);
    expect(await loadTopSupporters(fetcher)).toEqual([top]);
    next(tops("Rin"));
    await vi.waitFor(async () => expect((await loadTopSupporters(fetcher))[0]?.name).toBe("Rin"));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("waits for a new list when the last one is old, and keeps that when the read fails", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { loadTopSupporters } = await fresh();
    const fetcher = respond(tops("Miku"), tops("Rin"), answer({}, 500));
    await loadTopSupporters(fetcher);
    vi.setSystemTime(Date.now() + 3_600_000);
    expect((await loadTopSupporters(fetcher))[0]?.name).toBe("Rin");
    vi.setSystemTime(Date.now() + 3_600_000);
    expect((await loadTopSupporters(fetcher))[0]?.name).toBe("Rin");
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(skipEdgeCache).not.toHaveBeenCalled();
  });

  it("goes on with an old list when the new one is late", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { loadTopSupporters } = await fresh();
    const fetcher = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(tops("Miku"))
      .mockImplementationOnce(() => new Promise(() => {}));
    await loadTopSupporters(fetcher);
    vi.setSystemTime(Date.now() + 3_600_000);
    expect(await loadTopSupporters(fetcher)).toEqual([top]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("asks a failing sekai-api again only after 30 s, and stays at the edge", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { loadTopSupporters } = await fresh();
    const fetcher = respond(answer({}, 404), tops("Miku"));
    expect(await loadTopSupporters(fetcher)).toEqual([]);
    expect(await loadTopSupporters(fetcher)).toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 30_001);
    expect(await loadTopSupporters(fetcher)).toEqual([top]);
    expect(skipEdgeCache).not.toHaveBeenCalled();
  });
});

describe("loadSupporters", () => {
  it("reads sekai-api's list once for five minutes", async () => {
    const { loadSupporters } = await fresh();
    const fetcher = respond(list("Rin"));
    const [first, second] = await Promise.all([loadSupporters(fetcher), loadSupporters(fetcher)]);
    expect(first?.tips).toEqual([{ name: "Rin", sites: [] }]);
    expect(second).toBe(first);
    expect(await loadSupporters(fetcher)).toBe(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.test/supporters");
    expect(skipEdgeCache).not.toHaveBeenCalled();
  });

  it("keeps the last list when a read fails or answers none", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { loadSupporters } = await fresh();
    const fetcher = respond(list("Rin"), answer({}, 500), answer({ data: null }), list("Len"));
    const first = await loadSupporters(fetcher);
    vi.setSystemTime(Date.now() + 300_001);
    expect(await loadSupporters(fetcher)).toBe(first);
    expect(await loadSupporters(fetcher)).toBe(first);
    expect(fetcher).toHaveBeenCalledTimes(2);
    vi.setSystemTime(Date.now() + 30_001);
    expect(await loadSupporters(fetcher)).toBe(first);
    vi.setSystemTime(Date.now() + 30_001);
    expect((await loadSupporters(fetcher))?.tips[0]?.name).toBe("Len");
    expect(skipEdgeCache).not.toHaveBeenCalled();
  });

  it("is null before any read, which no edge keeps, and without a sekai-api", async () => {
    const { loadSupporters, supportersEnabled } = await fresh();
    const failing = respond(answer({}, 404));
    expect(await Promise.all([loadSupporters(failing), loadSupporters(failing)])).toEqual([
      null,
      null
    ]);
    expect(await loadSupporters(failing)).toBeNull();
    expect(skipEdgeCache).toHaveBeenCalledTimes(3);
    env.SEKAI_API_BASE_URL = "";
    const fetcher = respond();
    expect(supportersEnabled()).toBe(false);
    expect(await loadSupporters(fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
