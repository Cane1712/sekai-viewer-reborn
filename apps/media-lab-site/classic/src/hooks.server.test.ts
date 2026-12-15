import { describe, expect, it, vi } from "vitest";
import { handle } from "./hooks.server";

type HandleInput = Parameters<typeof handle>[0];

const run = async (path: string, region?: string, method = "GET") => {
  const url = new URL(path, "https://media.example");
  const readCookie = vi.fn((name: string) => (name.includes("region") ? region : undefined));
  const event = {
    cookies: { get: readCookie },
    request: new Request(url, { method }),
    url,
    route: { id: null },
    locals: {},
    isDataRequest: false
  } as unknown as HandleInput["event"];
  const resolve = vi.fn<HandleInput["resolve"]>(async () => new Response("page"));
  const response = await handle({ event, resolve });
  return { response, resolve, readCookie };
};

describe("classic hooks: old addresses", () => {
  it("sends a selector leaf to the saved region, uncached", async () => {
    const { response, resolve } = await run("/classic/storyreader/eventStory/120/1", "en");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/classic/story-reader/en/event/120-1");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("reads percent-encoded segments before choosing the saved region", async () => {
    const { response } = await run("/classic/storyreader/%65ventStory/120/%31", "en");
    expect(response.headers.get("location")).toBe("/classic/story-reader/en/event/120-1");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("lets a redirect that does not depend on the visitor be cached", async () => {
    const asked = await run("/classic/storyreader/eventStory/120/1?region=tw", "en");
    expect(asked.response.status).toBe(308);
    expect(asked.response.headers.get("location")).toBe(
      "/classic/story-reader/tw/event/120-1?region=tw"
    );
    expect(asked.response.headers.has("cache-control")).toBe(false);

    const live2d = await run("/classic/l2d", "en");
    expect(live2d.response.status).toBe(308);
    expect(live2d.response.headers.get("location")).toBe("/classic/live2d");
    expect(live2d.response.headers.has("cache-control")).toBe(false);
  });

  it("reads the saved region only for a redirect that depends on it", async () => {
    expect(
      (await run("/classic/storyreader/eventStory/120/1", "en")).readCookie
    ).toHaveBeenCalled();
    for (const path of [
      "/classic/live2d",
      "/classic/storyreader/eventStory",
      "/classic/storyreader/eventStory/120/1?region=tw",
      "/classic/l2d"
    ]) {
      expect((await run(path, "en")).readCookie).not.toHaveBeenCalled();
    }
  });

  it("leaves current addresses and other methods to the router", async () => {
    expect((await run("/classic/storyreader/eventStory")).resolve).toHaveBeenCalled();
    expect((await run("/classic/l2d", undefined, "POST")).resolve).toHaveBeenCalled();
  });
});
