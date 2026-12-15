import { beforeEach, describe, expect, it, vi } from "vitest";

const loadSelectorLevel = vi.hoisted(() => vi.fn());

vi.mock("#classic/server/story/classic-selector.server.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#classic/server/story/classic-selector.server.js")>()),
  loadSelectorLevel
}));

const { SelectorNotFoundError } = await import("#classic/server/story/classic-selector.server.js");
const { loadSelectorPage } = await import("./classic-selector-page.server.js");

const event = (path: string | undefined, query = "") => ({
  params: { path },
  url: new URL(`https://x.test/classic/storyreader/eventStory/${path ?? ""}${query}`),
  fetch: vi.fn()
});

describe("loadSelectorPage", () => {
  beforeEach(() => {
    loadSelectorLevel.mockReset();
  });

  it("loads the selector level of a shorter path", async () => {
    const level = { trail: [], layout: "default", tiles: [] };
    loadSelectorLevel.mockResolvedValue(level);
    const request = event("120", "?region=en");
    await expect(loadSelectorPage("text", "eventStory", request)).resolves.toEqual({
      kind: "text",
      category: "eventStory",
      segments: ["120"],
      level
    });
    expect(loadSelectorLevel).toHaveBeenCalledWith("eventStory", ["120"], {
      kind: "text",
      region: "en",
      fetch: request.fetch,
      searchParams: request.url.searchParams
    });
  });

  it("loads the category root without a path", async () => {
    loadSelectorLevel.mockResolvedValue({ trail: [], layout: "default", tiles: [] });
    const page = await loadSelectorPage("live2d", "eventStory", event(undefined));
    expect(page.segments).toEqual([]);
    expect(loadSelectorLevel).toHaveBeenCalledWith(
      "eventStory",
      [],
      expect.objectContaining({ kind: "live2d", region: "jp" })
    );
  });

  it("redirects a leaf path to the story's reader in the page's region", async () => {
    await expect(
      loadSelectorPage("live2d", "eventStory", event("120/1", "?region=tw"))
    ).rejects.toMatchObject({
      status: 307,
      location: "/classic/live2d/story-reader/tw/event/120-1"
    });
    expect(loadSelectorLevel).not.toHaveBeenCalled();
  });

  it("answers 404 for a path that is no selector level", async () => {
    await expect(loadSelectorPage("text", "eventStory", event("abc"))).rejects.toMatchObject({
      status: 404
    });
    expect(loadSelectorLevel).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown parent", async () => {
    loadSelectorLevel.mockRejectedValue(new SelectorNotFoundError());
    await expect(loadSelectorPage("text", "eventStory", event("999"))).rejects.toMatchObject({
      status: 404
    });
  });

  it("renders the page without a level when the master data fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    loadSelectorLevel.mockRejectedValue(new Error("master API down"));
    await expect(loadSelectorPage("text", "eventStory", event("120"))).resolves.toEqual({
      kind: "text",
      category: "eventStory",
      segments: ["120"],
      level: null
    });
    expect(consoleError).toHaveBeenCalledWith(
      "Failed to load the story selector:",
      expect.any(Error)
    );
    consoleError.mockRestore();
  });
});
