import { describe, expect, it, vi } from "vitest";
import { handle } from "./hooks.server";

type HandleInput = Parameters<typeof handle>[0];

const run = async (path: string, region?: string, method = "GET") => {
  const url = new URL(path, "https://tools.example");
  const event = {
    cookies: { get: (name: string) => (name.includes("region") ? region : undefined) },
    request: new Request(url, { method }),
    url,
    route: { id: null },
    locals: {},
    isDataRequest: false
  } as unknown as HandleInput["event"];
  const resolve = vi.fn<HandleInput["resolve"]>(async () => new Response("page"));
  const response = await handle({ event, resolve });
  return { response, resolve };
};

describe("classic hooks: old addresses", () => {
  it("redirects a region-less tracker address to the saved region, uncached", async () => {
    const { response, resolve } = await run("/classic/eventtracker?id=150", "tw");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/classic/tracker/tw?eventId=150");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("falls back to JP without a saved region", async () => {
    const { response } = await run("/classic/eventtracker");
    expect(response.headers.get("location")).toBe("/classic/tracker/jp");
  });

  it("prefers the region an encoded address names to the saved one", async () => {
    const { response } = await run("/classic/eventtracker/%65n", "tw");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/classic/tracker/en");
  });

  it("leaves current addresses and other methods to the router", async () => {
    expect((await run("/classic/tracker/jp")).resolve).toHaveBeenCalled();
    expect((await run("/classic/tracker/jp?id=12&region=en")).resolve).toHaveBeenCalled();
    expect((await run("/classic/eventtracker", undefined, "POST")).resolve).toHaveBeenCalled();
  });
});
