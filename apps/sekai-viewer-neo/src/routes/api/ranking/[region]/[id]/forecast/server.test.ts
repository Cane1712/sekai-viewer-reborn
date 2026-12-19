import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./+server.js";

vi.mock("$app/env/private", () => ({
  SEKAI_API_BASE_URL: "https://ranking.test",
  SEKAI_MASTER_API_BASE_URL: "https://master.test/api/v1"
}));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const START = Date.parse("2026-12-11T06:00:00.000Z");

const event = (id: number, startAt: number, days = 8, eventType = "marathon") => ({
  id,
  name: `Event ${id}`,
  eventType,
  startAt,
  aggregateAt: startAt + days * DAY - 1000,
  closedAt: startAt + days * DAY + 2 * HOUR
});

/** sekai-api's graph of a rank rising evenly to `final` from `start` over `days` until `until`. */
const graph = (start: number, final: number, until: number, days = 8) => {
  const rows = [];
  for (let at = start + HOUR; at <= until; at += HOUR) {
    rows.push({
      timestamp: new Date(at).toISOString(),
      score: String(Math.round((final * (at - start)) / (days * DAY)))
    });
  }
  return { status: "success", data: { eventRankings: rows } };
};

const live = event(229, START, 8);
const earlier = Array.from({ length: 8 }, (_, index) =>
  event(228 - index, START - (index + 1) * 9 * DAY)
);

const fakeFetch = (now: number, eventType = "marathon") => {
  const urls: string[] = [];
  const fetch = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    urls.push(url.toString());
    const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    if (url.host === "master.test") {
      if (url.pathname.endsWith("/events/jp/229")) return reply({ ...live, eventType });
      if (url.pathname.endsWith("/events/jp/list")) return reply({ items: earlier });
      return new Response("{}", { status: 404 });
    }
    const id = Number(url.pathname.split("/")[2]);
    if (id === 229) return reply(graph(START, 2_000_000, now));
    const past = earlier.find((item) => item.id === id);
    if (past) return reply(graph(past.startAt, 1_000_000, past.aggregateAt + 15 * 60_000));
    return new Response("{}", { status: 404 });
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, urls };
};

const call = (fetch: typeof globalThis.fetch, rank = "1000") => {
  const headers: Record<string, string> = {};
  const request = {
    params: { region: "jp", id: "229" },
    url: new URL(`https://neo.test/api/ranking/jp/229/forecast?rank=${rank}`),
    fetch,
    setHeaders: (values: Record<string, string>) => Object.assign(headers, values)
  } as unknown as Parameters<typeof GET>[0];
  return { response: GET(request), headers };
};

describe("GET /api/ranking/[region]/[id]/forecast", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => vi.useRealTimers());

  it("forecasts from six analogues' graphs fetched together, with the event's own", async () => {
    const now = START + 4 * DAY;
    vi.setSystemTime(now);
    const { fetch, urls } = fakeFetch(now);
    const { response, headers } = call(fetch);
    const body = await (await response).json();
    expect(body.method).toBe("analogue");
    expect(body.rank).toBe(1000);
    expect(body.p50 / 2_000_000).toBeCloseTo(1, 2);
    expect(body.path.at(-1).at).toBe(live.aggregateAt);
    expect(urls.filter((url) => url.includes("event_type=marathon"))).toHaveLength(1);
    const graphs = urls.filter((url) => url.startsWith("https://ranking.test/"));
    expect(graphs).toHaveLength(7);
    expect(graphs.every((url) => url.includes("rank=1000"))).toBe(true);
    expect(headers["cache-control"]).toBe("public, max-age=300");
  });

  it("keeps the straight line without fetching analogues early or for World Link", async () => {
    for (const [now, eventType] of [
      [START + 0.5 * DAY, "marathon"],
      [START + 4 * DAY, "world_bloom"]
    ] as const) {
      vi.setSystemTime(now);
      const { fetch, urls } = fakeFetch(now, eventType);
      const body = await (await call(fetch).response).json();
      expect(body).toMatchObject({ method: "linear", p10: null, p90: null });
      expect(urls.filter((url) => url.startsWith("https://ranking.test/"))).toHaveLength(1);
      expect(urls.some((url) => url.includes("/list"))).toBe(false);
    }
  });

  it("is 404 once the event is over and 400 for a bad rank", async () => {
    vi.setSystemTime(START + 9 * DAY);
    await expect(call(fakeFetch(START + 9 * DAY).fetch).response).rejects.toMatchObject({
      status: 404
    });
    vi.setSystemTime(START + 4 * DAY);
    await expect(call(fakeFetch(START + 4 * DAY).fetch, "0").response).rejects.toMatchObject({
      status: 400
    });
  });
});
