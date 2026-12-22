import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ AFDIAN_USER_ID: "", AFDIAN_API_TOKEN: "" }));
vi.mock("$app/env/private", () => env);
const skipEdgeCache = vi.hoisted(() => vi.fn());
vi.mock("./page-cache.js", () => ({ skipEdgeCache }));

const NOW = 1_800_000_000_000;
const seconds = NOW / 1000;
const day = 86_400;

const sponsor = (
  id: string,
  name: string,
  plan: { name: string; price?: string; expire_time?: number },
  paidDaysAgo = 1
) => ({
  current_plan: plan,
  last_pay_time: seconds - paidDaysAgo * day,
  user: { user_id: id, name }
});
const none = { name: "" };
const small = { name: "Small", price: "5.00", expire_time: seconds + day };
const big = { name: "Big", price: "30.00", expire_time: seconds + day };

const page = (list: unknown[], total_page = 1) => ({
  ec: 200,
  em: "",
  data: { total_count: list.length, total_page, list }
});

const setUp = () => {
  env.AFDIAN_USER_ID = "abc";
  env.AFDIAN_API_TOKEN = "tok3n";
};

beforeEach(() => {
  vi.resetModules();
  skipEdgeCache.mockClear();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  env.AFDIAN_USER_ID = "";
  env.AFDIAN_API_TOKEN = "";
  return () => vi.useRealTimers();
});

describe("afdianTiers", () => {
  it("groups people by their current tier, dearest first, then recent one-off support", async () => {
    const { afdianTiers } = await import("./afdian.js");
    expect(
      afdianTiers(
        [
          page([
            sponsor("1", "Yuki", small),
            sponsor("2", "ann", big),
            sponsor("3", " Bob ", big),
            sponsor("4", "Tip", none, 89),
            sponsor("5", "Old tip", none, 91),
            sponsor("6", "Ran out", { ...big, expire_time: seconds - 1 }, 40),
            sponsor("7", "  ", big),
            { ...sponsor("9", "Never paid", none), all_sum_amount: "0.00" },
            // joined before the tier's price went up
            sponsor("10", "Early", { ...big, price: "20.00" })
          ]),
          // the same person again: the list moved while it was read
          page([
            sponsor("1", "Yuki", small),
            sponsor("8", "Forever", { name: "Small", price: "5.00" })
          ])
        ],
        NOW
      )
    ).toEqual([
      { title: "Big", amountCents: 3000, names: ["ann", "Bob", "Early"] },
      { title: "Small", amountCents: 500, names: ["Forever", "Yuki"] },
      { title: null, amountCents: 0, names: ["Ran out", "Tip"], tips: true }
    ]);
  });

  it("is empty for a body without sponsors", async () => {
    const { afdianTiers } = await import("./afdian.js");
    expect(afdianTiers([null, {}, page([])], NOW)).toEqual([]);
  });
});

describe("afdianRequest", () => {
  it("signs token, then the sorted fields", async () => {
    const { afdianRequest } = await import("./afdian.js");
    expect(afdianRequest("abc", "123", 1, 1_624_339_905_999)).toEqual({
      user_id: "abc",
      params: '{"page":1}',
      ts: 1_624_339_905,
      // md5 of: 123params{"page":1}ts1624339905user_idabc
      sign: "51c9ed02cecefb0d96264675eb2980be"
    });
  });
});

describe("loadAfdianSupporters", () => {
  it("is null without a user id or a token", async () => {
    const { afdianEnabled, loadAfdianSupporters } = await import("./afdian.js");
    const fetcher = vi.fn<typeof fetch>();
    expect(afdianEnabled()).toBe(false);
    expect(await loadAfdianSupporters(fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("reads every page once and keeps the list for an hour", async () => {
    setUp();
    const { afdianEnabled, loadAfdianSupporters } = await import("./afdian.js");
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(page([sponsor("1", "Yuki", small)], 2)))
      .mockResolvedValueOnce(Response.json(page([sponsor("2", "ann", big)], 2)));
    expect(afdianEnabled()).toBe(true);
    const tiers = await loadAfdianSupporters(fetcher);
    expect(tiers?.map((tier) => tier.names)).toEqual([["ann"], ["Yuki"]]);
    expect(await loadAfdianSupporters(fetcher)).toBe(tiers);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const sent = fetcher.mock.calls.map(([url, init]) => ({
      url,
      params: JSON.parse(String(init?.body)).params
    }));
    expect(sent).toEqual([
      { url: "https://afdian.com/api/open/query-sponsor", params: '{"page":1}' },
      { url: "https://afdian.com/api/open/query-sponsor", params: '{"page":2}' }
    ]);
    for (const [, init] of fetcher.mock.calls) {
      const body = String(init?.body);
      expect(Object.keys(JSON.parse(body)).sort()).toEqual(["params", "sign", "ts", "user_id"]);
      expect(body).not.toContain("tok3n");
    }
    expect(skipEdgeCache).not.toHaveBeenCalled();
  });

  it("is null when it fails before ever answering, and logs only the error code", async () => {
    setUp();
    const { loadAfdianSupporters } = await import("./afdian.js");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ ec: 400005, data: { request: { sign: "s3cret" } } }))
      .mockResolvedValueOnce(new Response("", { status: 502 }))
      .mockResolvedValueOnce(Response.json({ ec: 200, data: {} }));
    for (let read = 0; read < 3; read += 1) {
      expect(await loadAfdianSupporters(fetcher)).toBeNull();
      vi.setSystemTime(Date.now() + 60_000);
    }
    expect(error.mock.calls.map(([thrown]) => String(thrown))).toEqual([
      "Error: afdian sponsors: code 400005",
      "Error: afdian sponsors: HTTP 502",
      "Error: afdian sponsors: no list"
    ]);
  });

  it("reads the pages after the first together, under one deadline", async () => {
    setUp();
    const { loadAfdianSupporters } = await import("./afdian.js");
    const answers: ((response: Response) => void)[] = [];
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(page([sponsor("1", "Yuki", small)], 3)))
      .mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const tiers = loadAfdianSupporters(fetcher);
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1]?.(Response.json(page([sponsor("3", "Rin", small)], 3)));
    answers[0]?.(Response.json(page([sponsor("2", "ann", big)], 3)));
    expect((await tiers)?.map((tier) => tier.names)).toEqual([["ann"], ["Rin", "Yuki"]]);
    expect(new Set(fetcher.mock.calls.map(([, init]) => init?.signal)).size).toBe(1);
  });

  it("shares one read, keeps every page that missed it out of the edge cache, then pauses", async () => {
    setUp();
    const { loadAfdianSupporters } = await import("./afdian.js");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error("timeout"));
    await Promise.all([loadAfdianSupporters(fetcher), loadAfdianSupporters(fetcher)]);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(skipEdgeCache).toHaveBeenCalledTimes(2);
    expect(await loadAfdianSupporters(fetcher)).toBeNull();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(skipEdgeCache).toHaveBeenCalledTimes(3);
  });

  it("keeps the last list when a later read fails", async () => {
    setUp();
    const { loadAfdianSupporters } = await import("./afdian.js");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(page([sponsor("1", "Yuki", small)])))
      .mockRejectedValueOnce(new Error("timeout"));
    const tiers = await loadAfdianSupporters(fetcher);
    vi.setSystemTime(NOW + 3_600_001);
    expect(await loadAfdianSupporters(fetcher)).toBe(tiers);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
