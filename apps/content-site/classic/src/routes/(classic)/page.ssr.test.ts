// @vitest-environment node
import { render } from "svelte/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("#classic/settings/classic-settings.svelte.js", () => ({
  getClassicSettings: () => ({ contentDisplay: { showSpoilerContent: false } })
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import HomePage from "./+page.svelte";

afterEach(() => {
  vi.useRealTimers();
});

const pending = new Promise<never>(() => {});
const renderAt = (time: string): string => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.parse(time) });
  return render(HomePage, {
    props: {
      data: {
        initialRegion: "jp",
        versionsByRegion: {},
        multiPlayVersions: pending,
        announcements: pending,
        initialCard: pending,
        initialNews: pending,
        initialLatestData: pending
      } as never
    }
  }).body;
};

describe("classic home page server render", () => {
  // A cached page is hydrated on another day than it was rendered, so the seasonal content
  // waits for the browser clock instead of differing between the two renders.
  it("renders the same seasonal content on either side of a boundary", () => {
    const before = renderAt("2026-12-05T14:59:59Z");
    const birthday = renderAt("2026-12-05T15:00:01Z");
    const newYearEve = renderAt("2026-12-31T14:00:00Z");

    expect(birthday).toBe(before);
    expect(newYearEve).toBe(before);
    expect(before).toContain("banner-new.webp");
  });
});
