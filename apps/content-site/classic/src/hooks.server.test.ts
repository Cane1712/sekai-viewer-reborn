import { describe, expect, it, vi } from "vitest";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  PUBLIC_TOOLS_SITE_BASE_URL: "https://tools.example/classic",
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: ""
}));

import { handle } from "./hooks.server";

type HandleInput = Parameters<typeof handle>[0];

const run = async (path: string, region?: string, method = "GET") => {
  const url = new URL(path, "https://viewer.example");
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
  it("redirects a content address to today's page in the saved region before rendering", async () => {
    const { response, resolve } = await run("/classic/card/12?x=1", "tw");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/classic/card/tw/12?x=1");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("redirects a percent-encoded content address as its plain spelling", async () => {
    const { response } = await run("/classic/%63ard/%31%32", "tw");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/classic/card/tw/12");
  });

  it("falls back to JP without a saved region", async () => {
    const { response } = await run("/classic/music");
    expect(response.headers.get("location")).toBe("/classic/musics/jp");
  });

  it("sends a tool address to the tools site, keeping the query", async () => {
    const { response } = await run("/classic/eventtracker?region=en");
    expect(response.headers.get("location")).toBe(
      "https://tools.example/classic/eventtracker?region=en"
    );
  });

  it("renders the 404 page for a lab address when the media lab is not configured", async () => {
    const { resolve } = await run("/classic/l2d");
    expect(resolve).toHaveBeenCalled();
  });

  it("leaves other requests and other methods to the router", async () => {
    expect((await run("/classic/support")).resolve).toHaveBeenCalled();
    expect((await run("/classic/card/12", undefined, "POST")).resolve).toHaveBeenCalled();
    expect((await run("/card/12")).resolve).toHaveBeenCalled();
  });
});
