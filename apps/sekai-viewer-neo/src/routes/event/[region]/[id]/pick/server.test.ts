import { afterEach, describe, expect, it, vi } from "vitest";
import { MasterApiError } from "@platform/sekai-domain";
import { request, resetRequest } from "#lib/test/app-server.js";

vi.mock("$app/env/private", () => ({
  SEKAI_MASTER_API_BASE_URL: "https://master.test/api/v1"
}));

const loaders = vi.hoisted(() => ({ loadPickRows: vi.fn(), loadBoosts: vi.fn() }));
vi.mock("#lib/server/loaders/event-pick.js", () => loaders);

import { GET } from "./+server.js";

const valid = {
  mode: "solo",
  difficulty: "master",
  power: "250000",
  bonus: "150",
  boost: "10",
  skills: "100,100,100,100,100,100"
};

const call = async (
  query: Record<string, string> = {},
  params: { region: string; id: string } = { region: "jp", id: "120" }
) => {
  const search = new URLSearchParams({ ...valid, ...query });
  for (const [key, value] of Object.entries(query)) if (value === "\u0000") search.delete(key);
  const headers: Record<string, string> = {};
  const fetch = vi.fn();
  const response = await GET({
    params,
    url: new URL(`https://neo.test/event/${params.region}/${params.id}/pick?${search}`),
    fetch,
    setHeaders: (values: Record<string, string>) => Object.assign(headers, values)
  } as unknown as Parameters<typeof GET>[0]);
  return { response, headers, fetch };
};

const rows = { status: "available", rows: [{ musicId: 1, title: "Song", points: 1234 }] };

afterEach(() => {
  loaders.loadPickRows.mockReset();
  loaders.loadBoosts.mockReset();
  resetRequest();
});

describe("GET /event/[region]/[id]/pick", () => {
  it("answers 404 for an unknown region or a bad event id", async () => {
    await expect(call({}, { region: "xx", id: "1" })).rejects.toMatchObject({ status: 404 });
    await expect(call({}, { region: "jp", id: "abc" })).rejects.toMatchObject({ status: 404 });
    await expect(call({}, { region: "jp", id: "0" })).rejects.toMatchObject({ status: 404 });
    expect(loaders.loadPickRows).not.toHaveBeenCalled();
  });

  it.each([
    ["mode", { mode: "manual" }],
    ["mode missing", { mode: "\u0000" }],
    ["difficulty", { difficulty: "easy" }],
    ["power below range", { power: "0" }],
    ["power above range", { power: "10000001" }],
    ["power not a number", { power: "lots" }],
    ["power missing", { power: "\u0000" }],
    ["power blank", { power: "  " }],
    ["bonus below range", { bonus: "-1" }],
    ["bonus above range", { bonus: "10001" }],
    ["boost below range", { boost: "0" }],
    ["boost above range", { boost: "101" }],
    ["too few skills", { skills: "100,100,100,100,100" }],
    ["too many skills", { skills: "100,100,100,100,100,100,100" }],
    ["missing skills", { skills: "\u0000" }],
    ["skill out of range", { skills: "100,100,100,100,100,1001" }],
    ["skill not a number", { skills: "100,100,x,100,100,100" }],
    ["skill empty", { skills: "100,100,,100,100,100" }]
  ])("rejects an invalid team: %s", async (_name, query) => {
    const { response, headers } = await call(query);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "invalid" });
    expect(headers).toEqual({});
    expect(loaders.loadPickRows).not.toHaveBeenCalled();
  });

  it("answers the rows and the boost table, cached five minutes", async () => {
    const boosts = [{ boost: 1, cost: 0 }];
    loaders.loadPickRows.mockResolvedValue(rows);
    loaders.loadBoosts.mockResolvedValue(boosts);
    const { response, headers, fetch } = await call();
    expect(response.status).toBe(200);
    expect(headers).toEqual({ "cache-control": "public, max-age=300" });
    expect(await response.json()).toEqual({ ...rows, boosts });
    expect(loaders.loadPickRows).toHaveBeenCalledWith(expect.anything(), fetch, "jp", {
      mode: "solo",
      difficulty: "master",
      power: 250000,
      bonus: 150,
      boost: 10,
      skills: [100, 100, 100, 100, 100, 100]
    });
    expect(loaders.loadBoosts).toHaveBeenCalledWith(expect.anything(), "jp");
  });

  it("rounds power and boost to whole numbers but keeps a fractional bonus", async () => {
    loaders.loadPickRows.mockResolvedValue(rows);
    loaders.loadBoosts.mockResolvedValue([]);
    await call({
      mode: "auto",
      difficulty: "append",
      power: "123456.6",
      boost: "2.4",
      bonus: "12.5",
      skills: "0,1,2,3,4,1000"
    });
    expect(loaders.loadPickRows.mock.calls[0]?.[3]).toEqual({
      mode: "auto",
      difficulty: "append",
      power: 123457,
      bonus: 12.5,
      boost: 2,
      skills: [0, 1, 2, 3, 4, 1000]
    });
  });

  it("accepts the range limits", async () => {
    loaders.loadPickRows.mockResolvedValue(rows);
    loaders.loadBoosts.mockResolvedValue([]);
    const { response } = await call({
      power: "1",
      bonus: "0",
      boost: "100",
      skills: "0,0,0,0,0,1000"
    });
    expect(response.status).toBe(200);
  });

  it("answers an empty boost table when the API cannot give it, marking the answer", async () => {
    loaders.loadPickRows.mockResolvedValue(rows);
    loaders.loadBoosts.mockRejectedValue(new MasterApiError("boosts/jp/list", 503));
    const { response } = await call();
    expect(await response.json()).toEqual({ ...rows, boosts: [] });
    expect(request.locals.edgeCache).toBe("skip");
  });

  it("passes the loader's own unavailable answer on", async () => {
    loaders.loadPickRows.mockResolvedValue({ status: "unavailable", reason: "region" });
    loaders.loadBoosts.mockResolvedValue([]);
    const { response } = await call({}, { region: "jp", id: "120" });
    expect(await response.json()).toEqual({
      status: "unavailable",
      reason: "region",
      boosts: []
    });
  });

  it("rethrows an unexpected error from the boost table", async () => {
    loaders.loadPickRows.mockResolvedValue(rows);
    loaders.loadBoosts.mockRejectedValue(new TypeError("broken"));
    await expect(call()).rejects.toThrow("broken");
  });
});
