// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";
import { JP_SOLO_FORMULA_VERSION, MUSIC_META_SOURCES } from "#lib/music-recommender.js";
import { makeDefaultPlanInputs } from "#lib/target-plan-query.js";
import { goto } from "../lib/test/app-navigation";
import type { PageData } from "./music-recommender/$types";
import MusicRecommenderPage from "./music-recommender/+page.svelte";

vi.mock("$app/env", () => ({ browser: true, dev: false }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test"
}));

const pagePath = resolve(process.cwd(), "src/routes/music-recommender/+page.svelte");
const layoutPath = resolve(process.cwd(), "src/routes/+layout.svelte");
const layoutServerPath = resolve(process.cwd(), "src/routes/+layout.server.ts");
const messagesPath = resolve(
  process.cwd(),
  "../../packages/i18n-source/tools-site/music-recommender.json"
);
const runtimePath = resolve(process.cwd(), "src/lib/i18n/runtime.ts");

const createResults = (count: number): PageData["items"] =>
  Array.from({ length: count }, (_, index) => ({
    rank: index + 1,
    musicId: 1_000 + index,
    difficulty: "expert",
    musicTime: 180,
    score: 100_000 - index,
    eventPoints: 200_000 - index,
    title: null,
    jacketAssetBundleName: null,
    availableRegions: [],
    level: null
  }));

const createPageData = (items = createResults(126)): PageData => ({
  status: "available",
  source: MUSIC_META_SOURCES["sekai-best"],
  metric: "score",
  inputs: {
    source: "sekai-best",
    region: "jp",
    metric: "score",
    mode: "jp-solo",
    deckPower: 200000,
    deckBonus: 0,
    boostMultiplier: 1,
    skillRates: Array.from({ length: 6 }, () => 0),
    noSkill: false
  },
  items,
  formulaVersion: JP_SOLO_FORMULA_VERSION,
  provenance: null,
  sourceHash: null,
  reasonCode: null,
  reason: null,
  missingFields: [],
  invalidFields: [],
  plan: { status: "idle", inputs: makeDefaultPlanInputs() },
  uiLocale: "en",
  i18nMessages: {},
  globalNotices: [],
  siteVersion: "test",
  sidebarCollapsed: false,
  dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
  preferredTrackerRegion: null
});

const getRows = (container: HTMLElement): HTMLTableRowElement[] =>
  Array.from(container.querySelectorAll<HTMLTableRowElement>("tbody tr"));

const getRank = (row: HTMLTableRowElement | undefined): string | undefined =>
  row?.querySelector(".rank-cell")?.textContent?.trim();

const renderPage = (data: PageData) =>
  render(MusicRecommenderPage, { params: {}, data, form: null });

const createMissingInputPageData = (): PageData => ({
  ...createPageData([]),
  status: "unavailable",
  inputs: { ...createPageData([]).inputs, deckPower: null },
  reasonCode: "missing-inputs",
  reason: "A raw JP Solo deck power total is required for this calculation.",
  missingFields: ["deckPower"],
  invalidFields: []
});

beforeEach(() => {
  goto.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("music recommender UI contract", () => {
  it("consumes the generated page data contract and keeps calculations server-side", async () => {
    const source = await readFile(pagePath, "utf8");
    expect(source).toContain('type PageData = PageProps["data"]');
    expect(source).toContain('type MusicRecommendation = PageData["items"][number]');
    expect(source).toContain("let { data }: PageProps = $props()");
    expect(source).toContain("reloadWithQuery({ source: next })");
    expect(source).toContain("sourceHash");
    expect(source).toContain("lastModifiedAt");
    expect(source).toContain("formulaVersion");
    expect(source).toContain("durationNotRanked");
    expect(source).not.toContain("RecommenderPageData");
    expect(source).not.toContain("as unknown");
    expect(source).not.toContain("sourceRevision");
    expect(source).not.toContain("calculateJpSoloYield");
    expect(source).not.toContain("rankMusicRecommendations");
  });

  it("exposes the required states, inputs, and the Solo and Auto modes", async () => {
    const source = await readFile(pagePath, "utf8");
    expect(source).toContain("let noSkill = $state");
    expect(source).toContain("Array.from({ length: 6 }");
    expect(source).toContain('"musicRecommender.incomplete"');
    // The loading state is the results table itself, header included, so nothing shifts.
    expect(source).toContain('<table class="results-table" aria-hidden="true">');
    expect(source).not.toContain("result-skeleton");
    expect(source).toContain('data.status === "unavailable"');
    expect(source).toContain("getUnavailableMessageKey(data.reasonCode)");
    expect(source).toContain("FIELD_DETAIL_REASON_CODES.has(data.reasonCode)");
    expect(source).not.toMatch(/data\.reason(?!Code)/);
    expect(source).toContain("data.missingFields.join");
    expect(source).toContain("data.invalidFields.join");
    expect(source).toContain('id: "jp-solo"');
    expect(source).toContain('id: "auto"');
    expect(source).toContain("enabled: false");
  });

  it("shows the modes as tabs, with Solo and Auto selectable and the rest not available yet", () => {
    renderPage(createPageData());

    expect(screen.getByRole("tablist", { name: "Mode" })).toBeTruthy();
    const solo = screen.getByRole("tab", { name: "Solo" });
    expect(solo.getAttribute("aria-selected")).toBe("true");
    expect(solo.getAttribute("tabindex")).toBe("0");
    const auto = screen.getByRole("tab", { name: "Auto" });
    expect(auto.getAttribute("aria-selected")).toBe("false");
    expect(auto.getAttribute("tabindex")).toBe("-1");
    expect(auto).toHaveProperty("disabled", false);
    for (const name of [/^Multi/, /^Challenge/, /^Cheerful Carnival/]) {
      const tab = screen.getByRole("tab", { name });
      expect(tab).toHaveProperty("disabled", true);
      expect(tab.textContent).toContain("Not available yet");
    }
    const panel = screen.getByRole("tabpanel");
    expect(panel.getAttribute("aria-labelledby")).toBe(solo.id);
    expect(solo.getAttribute("aria-controls")).toBe(panel.id);
  });

  it("moves focus between enabled modes with the arrow keys and selects only on activation", async () => {
    renderPage(createMissingInputPageData());
    const solo = screen.getByRole("tab", { name: "Solo" });
    const auto = screen.getByRole("tab", { name: "Auto" });

    solo.focus();
    await fireEvent.keyDown(solo, { key: "ArrowRight" });
    expect(document.activeElement).toBe(auto);
    // Manual activation: moving focus does not change the mode.
    expect(solo.getAttribute("aria-selected")).toBe("true");
    expect(auto.getAttribute("aria-selected")).toBe("false");

    // Past Auto come only disabled modes, so the next enabled tab is Solo again.
    await fireEvent.keyDown(auto, { key: "ArrowRight" });
    expect(document.activeElement).toBe(solo);

    await fireEvent.keyDown(solo, { key: "End" });
    expect(document.activeElement).toBe(auto);
    await fireEvent.keyDown(auto, { key: "Home" });
    expect(document.activeElement).toBe(solo);
    expect(solo.getAttribute("aria-selected")).toBe("true");

    // Enter and Space on a native button arrive as a click.
    await fireEvent.click(auto);
    expect(auto.getAttribute("aria-selected")).toBe("true");
    expect(goto).not.toHaveBeenCalled();
  });

  it("does not make the mode panel itself a tab stop, since it holds the inputs", () => {
    renderPage(createPageData());

    expect(screen.getByRole("tabpanel").hasAttribute("tabindex")).toBe(false);
  });

  it("treats World Bloom as an event, not a mode: the deck bonus takes the support deck bonus", () => {
    renderPage(createPageData());

    expect(screen.queryByRole("tab", { name: /World Bloom/ })).toBeNull();
    const deckBonus = screen.getByLabelText(/^Deck bonus/);
    const hint = document.getElementById(deckBonus.getAttribute("aria-describedby") ?? "");
    expect(hint?.textContent).toBe(
      "In a World Bloom event, enter the total including the support deck bonus."
    );
  });

  it("recalculates in the chosen mode and keeps it in the next calculation", async () => {
    renderPage(createPageData());

    await fireEvent.click(screen.getByRole("tab", { name: "Auto" }));

    expect(goto).toHaveBeenCalledTimes(1);
    const params = new URL(goto.mock.calls[0][0], "http://localhost").searchParams;
    expect(params.get("mode")).toBe("auto");
    expect(params.get("deckPower")).toBe("200000");
    expect(screen.getByRole("tab", { name: "Auto" }).getAttribute("aria-selected")).toBe("true");
  });

  it("only remembers the mode while there is nothing to calculate", async () => {
    renderPage(createMissingInputPageData());

    await fireEvent.click(screen.getByRole("tab", { name: "Auto" }));

    expect(goto).not.toHaveBeenCalled();
    expect(screen.getByRole("tab", { name: "Auto" }).getAttribute("aria-selected")).toBe("true");
  });

  it("starts on the mode of the page data", () => {
    const data = createPageData();
    data.inputs.mode = "auto";
    renderPage(data);

    expect(screen.getByRole("tab", { name: "Auto" }).getAttribute("aria-selected")).toBe("true");
  });

  it("registers the dedicated namespace and navigation entry", async () => {
    const [layout, layoutServer, runtime, messages] = await Promise.all([
      readFile(layoutPath, "utf8"),
      readFile(layoutServerPath, "utf8"),
      readFile(runtimePath, "utf8"),
      readFile(messagesPath, "utf8")
    ]);
    expect(layout).toContain('href: "/music-recommender"');
    expect(layout).toContain('page.url.pathname === "/music-recommender"');
    expect(layoutServer).toContain('"music-recommender"] as const');
    expect(runtime).toContain("musicRecommenderSourceMessages");
    expect(JSON.parse(messages)).toMatchObject({
      "musicRecommender.title": "JP Solo music recommender"
    });
  });

  it("keeps an invalid source unknown and does not render a fallback source link", async () => {
    const source = await readFile(pagePath, "utf8");

    expect(source).toContain("data.source === null");
    expect(source).toContain('translate("musicRecommender.sourceUnavailable")');
    expect(source).toContain("{#if data.source}");
    expect(source).toContain("href={data.source.url}");
    expect(source).not.toContain("SOURCE_URLS[source]");
  });

  it("shows last-modified provenance instead of a revision", async () => {
    const [source, messagesText] = await Promise.all([
      readFile(pagePath, "utf8"),
      readFile(messagesPath, "utf8")
    ]);
    const messages = JSON.parse(messagesText) as Record<string, string>;

    expect(source).toContain('translate("musicRecommender.lastModified")');
    expect(source).toContain("data.provenance?.lastModifiedAt");
    expect(messages["musicRecommender.lastModified"]).toBe("Source last modified");
    expect(messages["musicRecommender.sourceRevision"]).toBeUndefined();
  });

  it("renders only the first ten recommendations and preserves their global ranks", async () => {
    const { container } = renderPage(createPageData());

    expect(getRows(container)).toHaveLength(10);
    expect(getRank(getRows(container)[0])).toBe("1");
    expect(getRank(getRows(container)[9])).toBe("10");
    expect(screen.getByRole("heading", { level: 2, name: "Recommended songs" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: /recommendation pages/i })).toBeNull();
    expect(goto).not.toHaveBeenCalled();
  });

  it("defers required feedback for blank power until submit and validates integers", async () => {
    const { container } = renderPage(createMissingInputPageData());
    const input = container.querySelector('input[placeholder="e.g. 200000"]') as HTMLInputElement;

    expect(screen.getByText("Total team power")).toBeTruthy();
    expect(input.value).toBe("");
    expect(input.getAttribute("min")).toBe("1");
    expect(input.getAttribute("step")).toBe("1");
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(screen.queryByText("Enter a value.")).toBeNull();

    await fireEvent.submit(input.closest("form")!);

    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Enter a value.")).toBeTruthy();

    await fireEvent.input(input, { target: { value: "1.5" } });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Enter a positive whole-number team power.")).toBeTruthy();

    await fireEvent.input(input, { target: { value: "200000" } });
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(screen.queryByText("Enter a positive whole-number team power.")).toBeNull();

    const source = await readFile(pagePath, "utf8");
    const messages = JSON.parse(await readFile(messagesPath, "utf8")) as Record<string, string>;
    expect(source).toContain('translate("musicRecommender.score")');
    expect(messages["musicRecommender.score"]).toBe("Estimated live score");
    expect(messages["musicRecommender.scoreMetric"]).toBe("Estimated score per live");
  });

  it("updates the visible recommendations when the ranked result set changes", async () => {
    const data = createPageData();
    const { container, rerender } = renderPage(data);

    const replacementItems = data.items.map((item, index) => ({
      ...item,
      musicId: item.musicId + 10_000 + index
    }));
    const replacementData = { ...data, items: replacementItems };
    await rerender({ params: {}, data: replacementData, form: null });

    await waitFor(() => expect(getRows(container)).toHaveLength(10));
    expect(getRank(getRows(container)[0])).toBe("1");
    expect(getRows(container)[0].textContent).toContain("Music 11000");
  });

  it("keeps metric, source, and provenance output available", async () => {
    const data = createPageData();
    data.provenance = {
      sourceId: "sekai-best",
      sourceUrl: MUSIC_META_SOURCES["sekai-best"].url,
      recordCount: data.items.length,
      fetchedAt: "2026-01-01T00:00:00Z",
      contentHash: `sha256:${"a".repeat(64)}`,
      lastModifiedAt: "2026-01-01T00:00:00Z"
    };
    const { container } = renderPage(data);

    await fireEvent.change(screen.getByRole("combobox", { name: "Rank by metric" }), {
      target: { value: "eventPoints" }
    });
    await fireEvent.change(screen.getByRole("combobox", { name: "Music metadata source" }), {
      target: { value: "moesekai" }
    });

    expect(getRows(container)).toHaveLength(10);
    expect(screen.getByText("Source hash")).toBeTruthy();
    expect(screen.getByText(`sha256:${"a".repeat(64)}`)).toBeTruthy();
    expect(screen.getByText("Source last modified")).toBeTruthy();
    expect(goto).toHaveBeenCalledTimes(2);
  });

  it("reloads with the chosen region and keeps it in the next calculation", async () => {
    const { container } = renderPage(createPageData());
    const select = screen.getByRole("combobox", { name: "Region" });

    expect(select).toHaveProperty("value", "jp");
    expect(screen.queryByText(/Uses Japanese song data/)).toBeNull();

    await fireEvent.change(select, { target: { value: "tw" } });

    expect(goto).toHaveBeenCalledTimes(1);
    expect(new URL(goto.mock.calls[0][0], "http://localhost").searchParams.get("region")).toBe(
      "tw"
    );
    expect(screen.getByText(/Uses Japanese song data/)).toBeTruthy();

    await fireEvent.submit(
      container.querySelector('input[placeholder="e.g. 200000"]')!.closest("form")!
    );

    const lastUrl = goto.mock.calls.at(-1)?.[0] ?? "";
    expect(new URL(lastUrl, "http://localhost").searchParams.get("region")).toBe("tw");
  });

  it("starts on the region of the page data", () => {
    const data = createPageData();
    data.inputs.region = "kr";
    renderPage(data);

    expect(screen.getByRole("combobox", { name: "Region" })).toHaveProperty("value", "kr");
    expect(screen.getByText(/Uses Japanese song data/)).toBeTruthy();
  });

  it("says the region's song list is missing instead of showing a generic error", () => {
    const data = createMissingInputPageData();
    data.reasonCode = "region-data-unavailable";
    data.missingFields = [];
    renderPage(data);

    expect(screen.getByText("The song list for this region could not be loaded.")).toBeTruthy();
  });

  it("keeps the recommendation heading localized", async () => {
    const data = createPageData();
    const { rerender } = renderPage(data);
    await rerender({
      params: {},
      data: {
        ...data,
        i18nMessages: { "musicRecommender.results": "Top picks" }
      },
      form: null
    });

    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 2, name: "Top picks" })).toBeTruthy()
    );
  });

  it("renders small result sets and omits pagination for empty results", async () => {
    const smallResult = renderPage(createPageData(createResults(2)));

    expect(getRows(smallResult.container)).toHaveLength(2);
    expect(screen.queryByRole("navigation")).toBeNull();

    cleanup();
    renderPage(createPageData([]));

    expect(screen.getByText("No songs match these complete inputs.")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Recommendation pages" })).toBeNull();
  });

  it("uses the localized recommendation heading and removes obsolete pagination keys", async () => {
    const messages = JSON.parse(await readFile(messagesPath, "utf8")) as Record<string, string>;

    expect(messages["musicRecommender.results"]).toBe("Recommended songs");
    expect(messages["musicRecommender.deckPower"]).toBe("Total team power");
    expect(messages["musicRecommender.deckPowerPlaceholder"]).toBe("e.g. 200000");
    expect(messages["musicRecommender.deckPowerInvalid"]).toBe(
      "Enter a positive whole-number team power."
    );
    expect(messages["musicRecommender.scoreMetric"]).toBe("Estimated score per live");
    expect(messages["musicRecommender.score"]).toBe("Estimated live score");
    expect(messages["musicRecommender.pagination"]).toBeUndefined();
    expect(messages["musicRecommender.paginationSummary"]).toBeUndefined();
    expect(messages["musicRecommender.previousPage"]).toBeUndefined();
    expect(messages["musicRecommender.nextPage"]).toBeUndefined();
  });

  it("shows each song's title, chart, duration, and ID, and both values with a bar under the metric", () => {
    const items = createResults(3);
    items[0] = {
      ...items[0],
      title: "Tell Your World",
      jacketAssetBundleName: "jacket_s_001",
      level: 26
    };
    const { container } = renderPage(createPageData(items));
    const rows = getRows(container);

    expect(screen.getByText("Top 3 of 3")).toBeTruthy();
    const titled = rows[0];
    expect(titled.querySelector("th[scope=row]")?.textContent).toContain("Tell Your World");
    expect(titled.textContent).toContain("EXPERT 26 · 3:00 · Music 1000");
    expect(titled.textContent).toContain("100,000");
    expect(titled.textContent).toContain("200,000");
    expect(rows[1].querySelector("th[scope=row]")?.textContent).toContain("Music 1001");
    expect(rows[1].textContent).toContain("EXPERT · 3:00");
    expect(rows[1].textContent).not.toContain("· Music 1001");

    // The bar only marks the ranking metric and is not announced.
    for (const row of rows) {
      const bars = row.querySelectorAll(".metric-bar");
      expect(bars).toHaveLength(1);
      expect(bars[0].getAttribute("aria-hidden")).toBe("true");
    }
    expect(rows[0].querySelector<HTMLElement>(".metric-bar > span")?.style.inlineSize).toBe("100%");
    const header = container.querySelector('th[aria-sort="descending"]');
    expect(header?.textContent).toBe("Estimated live score");
  });

  it("loads each jacket from the bucket that holds the song", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const song = (index: number, availableRegions: string[]) => ({
      ...createResults(3)[index],
      jacketAssetBundleName: `jacket_s_00${index}`,
      availableRegions
    });
    const data = createPageData([song(0, ["en", "jp"]), song(1, ["en"]), song(2, [])]);
    const { container } = renderPage({ ...data, inputs: { ...data.inputs, region: "en" } });

    expect(getRows(container).map((row) => row.querySelector("img")?.getAttribute("src"))).toEqual([
      "https://assets.example.test/sekai-jp-assets/music/jacket/jacket_s_000/jacket_s_000.webp",
      "https://assets.example.test/sekai-en-assets/music/jacket/jacket_s_001/jacket_s_001.webp",
      "https://assets.example.test/sekai-en-assets/music/jacket/jacket_s_002/jacket_s_002.webp"
    ]);
  });

  it("groups the inputs under Team and Data and keeps the submit button full width", () => {
    renderPage(createPageData());

    expect(screen.getByRole("heading", { level: 3, name: "Team" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Data" })).toBeTruthy();
    const submit = screen.getByRole("button", { name: "Recalculate recommendations" });
    expect(submit.className).toContain("w-full");
    expect(submit.className).toContain("min-h-11");
  });
});
