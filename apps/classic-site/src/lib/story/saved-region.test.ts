import { beforeEach, describe, expect, it, vi } from "vitest";

const goto = vi.hoisted(() => vi.fn(async () => {}));
const readSavedRegion = vi.hoisted(() => vi.fn(() => "jp"));

vi.mock("$app/navigation", () => ({ goto }));
vi.mock("#classic/settings/classic-settings.svelte.js", () => ({ readSavedRegion }));

const { moveToSavedRegion, savedRegionHref } = await import("./saved-region.js");

const pageUrl = (href: string): URL => new URL(href);

describe("savedRegionHref", () => {
  it("adds the saved region to an address without one", () => {
    expect(savedRegionHref(pageUrl("https://x.test/classic/story?tab=1"), "en")?.href).toBe(
      "https://x.test/classic/story?tab=1&region=en"
    );
  });

  it("keeps an address that already names a region", () => {
    expect(savedRegionHref(pageUrl("https://x.test/story?region=tw"), "en")).toBeNull();
  });

  it("keeps an address when the saved region is the default one", () => {
    expect(savedRegionHref(pageUrl("https://x.test/story"), "jp")).toBeNull();
  });
});

describe("moveToSavedRegion", () => {
  beforeEach(() => {
    goto.mockClear();
  });

  it("replaces the history entry with the saved region's address", () => {
    readSavedRegion.mockReturnValue("kr");
    moveToSavedRegion(pageUrl("https://x.test/classic/story"));
    expect(goto).toHaveBeenCalledWith(new URL("https://x.test/classic/story?region=kr"), {
      replaceState: true
    });
  });

  it("stays on the page when it shows the saved region", () => {
    readSavedRegion.mockReturnValue("jp");
    moveToSavedRegion(pageUrl("https://x.test/classic/story"));
    expect(goto).not.toHaveBeenCalled();
  });
});
