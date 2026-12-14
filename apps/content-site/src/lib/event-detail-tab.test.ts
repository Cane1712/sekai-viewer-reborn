import { describe, expect, it } from "vitest";
import { readEventDetailTab, withEventDetailTab } from "./event-detail-tab";

const params = (search: string) => new URLSearchParams(search);

describe("event detail tab query", () => {
  it("reads each tab the URL names", () => {
    expect(readEventDetailTab(params("tab=overview"))).toBe("overview");
    expect(readEventDetailTab(params("tab=cards"))).toBe("cards");
    expect(readEventDetailTab(params("tab=musics"))).toBe("musics");
    expect(readEventDetailTab(params("tab=rewards"))).toBe("rewards");
  });

  it("falls back to Overview for a missing, unknown, or repeated tab", () => {
    expect(readEventDetailTab(params(""))).toBe("overview");
    expect(readEventDetailTab(params("tab=images"))).toBe("overview");
    expect(readEventDetailTab(params("tab=Cards"))).toBe("overview");
    expect(readEventDetailTab(params("tab="))).toBe("overview");
    expect(readEventDetailTab(params("tab=cards&tab=musics"))).toBe("overview");
  });

  it("writes the tab and leaves Overview out so the canonical URL has no parameter", () => {
    const url = new URL("https://example.test/event/jp/229");

    expect(withEventDetailTab(url, "cards").href).toBe(
      "https://example.test/event/jp/229?tab=cards"
    );
    expect(withEventDetailTab(new URL(`${url.href}?tab=cards`), "overview").href).toBe(url.href);
  });

  it("replaces any earlier tab values and keeps other parameters and the hash", () => {
    const url = new URL("https://example.test/event/jp/229?tab=cards&tab=x&spoiler=true#top");

    expect(withEventDetailTab(url, "rewards").href).toBe(
      "https://example.test/event/jp/229?spoiler=true&tab=rewards#top"
    );
  });
});
