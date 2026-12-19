import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env/private", () => ({
  SEKAI_MASTER_API_BASE_URL: "https://master.test/api/v1"
}));

const loaders = vi.hoisted(() => ({ loadEventRanking: vi.fn() }));
vi.mock("#lib/server/loaders/events.js", () => loaders);

import { GET } from "./+server.js";

const NOW = Date.parse("2026-12-19T00:00:00.000Z");
const DAY = 86_400_000;
const AFTER = String(NOW - 3_600_000);

const running = { id: 229, name: "Live", startAt: NOW - DAY, aggregateAt: NOW + DAY };

const call = async (
  options: {
    after?: string | null;
    event?: unknown;
    status?: number;
    params?: { region: string; id: string };
  } = {}
) => {
  const {
    after = AFTER,
    event = running,
    status = 200,
    params = { region: "jp", id: "229" }
  } = options;
  const fetch = vi.fn(async (input: string | URL | Request) =>
    String(input).includes("/events/")
      ? new Response(JSON.stringify(event), { status })
      : new Response("{}", { status: 404 })
  );
  const headers: Record<string, string> = {};
  const query = after === null ? "" : `?after=${after}`;
  const response = await GET({
    params,
    url: new URL(`https://neo.test/api/ranking/jp/229/latest${query}`),
    fetch,
    setHeaders: (values: Record<string, string>) => Object.assign(headers, values)
  } as unknown as Parameters<typeof GET>[0]);
  return { response, headers, fetch };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  loaders.loadEventRanking.mockReset();
});

describe("GET /api/ranking/[region]/[id]/latest", () => {
  it("answers 404 for an unknown region or a bad event id", async () => {
    await expect(call({ params: { region: "xx", id: "229" } })).rejects.toMatchObject({
      status: 404
    });
    await expect(call({ params: { region: "jp", id: "-3" } })).rejects.toMatchObject({
      status: 404
    });
  });

  it.each([
    ["missing", null],
    ["zero", "0"],
    ["negative", "-5"],
    ["not a number", "soon"],
    ["fractional", "1.5"],
    ["unsafe", "9007199254740993"]
  ])("answers 400 for an `after` that is %s", async (_name, after) => {
    await expect(call({ after })).rejects.toMatchObject({ status: 400 });
    expect(loaders.loadEventRanking).not.toHaveBeenCalled();
  });

  it("answers 404 when the event is missing or the API fails on it", async () => {
    await expect(call({ status: 404 })).rejects.toMatchObject({ status: 404 });
    await expect(call({ status: 500 })).rejects.toMatchObject({
      status: 503,
      body: { message: "Data is unavailable right now" }
    });
  });

  it("answers 404 when the API's answer is not an event", async () => {
    await expect(call({ event: { name: "no id" } })).rejects.toMatchObject({
      status: 404,
      body: { message: "Not running" }
    });
  });

  it("answers 404 once the event is no longer running", async () => {
    await expect(
      call({ event: { ...running, aggregateAt: NOW - 1000, closedAt: NOW + DAY } })
    ).rejects.toMatchObject({ status: 404, body: { message: "Not running" } });
    await expect(call({ event: { ...running, aggregateAt: NOW } })).rejects.toMatchObject({
      status: 404
    });
    expect(loaders.loadEventRanking).not.toHaveBeenCalled();
  });

  it("answers 404 for an event without an end", async () => {
    await expect(call({ event: { id: 229, name: "Open" } })).rejects.toMatchObject({
      status: 404
    });
  });

  it("falls back to closedAt as the end when there is no aggregateAt", async () => {
    loaders.loadEventRanking.mockResolvedValue({ status: "available", updatedAt: 1, tiers: [] });
    const { response } = await call({ event: { id: 229, name: "Closing", closedAt: NOW + DAY } });
    expect(response.status).toBe(200);
  });

  it("answers 503 when the ranking is unavailable", async () => {
    loaders.loadEventRanking.mockResolvedValue({ status: "unavailable" });
    await expect(call()).rejects.toMatchObject({
      status: 503,
      body: { message: "Data is unavailable right now" }
    });
  });

  it("answers 204 with a 30 second cache when nothing is newer", async () => {
    loaders.loadEventRanking.mockResolvedValue({ status: "unchanged" });
    const { response, headers } = await call();
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(headers).toEqual({ "cache-control": "public, max-age=30" });
  });

  it("answers the new snapshot as JSON with a 30 second cache", async () => {
    const ranking = {
      status: "available",
      updatedAt: NOW,
      tiers: [{ rank: 1, score: 100 }]
    };
    loaders.loadEventRanking.mockResolvedValue(ranking);
    const { response, headers, fetch } = await call();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual(ranking);
    expect(headers).toEqual({ "cache-control": "public, max-age=30" });
    expect(String(fetch.mock.calls[0]?.[0])).toBe("https://master.test/api/v1/events/jp/229");
    expect(loaders.loadEventRanking).toHaveBeenCalledWith(
      fetch,
      expect.anything(),
      "jp",
      expect.objectContaining({ id: 229, aggregateAt: NOW + DAY }),
      NOW,
      Number(AFTER)
    );
  });
});
