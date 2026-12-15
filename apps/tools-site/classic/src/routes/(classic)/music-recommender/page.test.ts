import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { goto } from "$app/navigation";
import { JP_MULTI_FORMULA_VERSION } from "#classic/music-recommender/music-recommender.js";
import { loadMusicRecommenderPageData } from "#classic/server/music-recommender.js";

vi.mock("$app/env", () => ({ browser: true, dev: false }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(async () => {}), replaceState: vi.fn() }));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/music-recommender"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import MusicRecommenderPage from "./+page.svelte";
import type { PageData } from "./$types";

const MULTI_NOTE = "Multiplayer results are estimates that have not been checked against the game.";

afterEach(() => {
  cleanup();
  vi.mocked(goto).mockClear();
  vi.unstubAllGlobals();
});

/** The page data for a query that has no team yet; it is built without any request. */
const dataFor = async (query: string): Promise<PageData> =>
  (await loadMusicRecommenderPageData(new URLSearchParams(query), () => {
    throw new Error("no request expected");
  })) as unknown as PageData;

const resultItem = {
  rank: 1,
  musicId: 1,
  difficulty: "master",
  musicTime: 100,
  score: 1_000_000,
  lowScore: null,
  eventPoints: 2_000,
  noteCount: 1_000,
  title: "Song",
  jacketAssetBundleName: null,
  availableRegions: ["jp"],
  level: 30
};

const resultData = async (mode: string, formulaVersion: string): Promise<PageData> =>
  ({
    ...(await dataFor(`region=jp&mode=${mode}`)),
    status: "available",
    reasonCode: null,
    reason: null,
    missingFields: [],
    inputs: {
      ...(await dataFor(`region=jp&mode=${mode}`)).inputs,
      deckPower: 250_000
    },
    items: [resultItem],
    formulaVersion
  }) as unknown as PageData;

describe("music recommender page", () => {
  it("submits the region of the data it was last given", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ status: "unavailable" }, { status: 503 }))
    );
    const { rerender } = render(MusicRecommenderPage, {
      data: await dataFor("region=jp")
    } as never);
    await rerender({ data: await dataFor("region=kr") } as never);

    await fireEvent.input(screen.getByLabelText("Total team power"), {
      target: { value: "250000" }
    });
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await fireEvent.click(screen.getByRole("button", { name: "Get Result" }));

    expect(goto).toHaveBeenCalledTimes(1);
    const submitted = new URL(String(vi.mocked(goto).mock.calls[0]![0]), "http://localhost");
    expect(submitted.searchParams.get("region")).toBe("kr");
  });

  it("marks Multi results as estimates", async () => {
    render(MusicRecommenderPage, {
      data: await resultData("multi", JP_MULTI_FORMULA_VERSION)
    } as never);

    expect(await screen.findByText(MULTI_NOTE)).toBeTruthy();
  });

  it("does not mark Solo results as estimates", async () => {
    const solo = await dataFor("region=jp");
    render(MusicRecommenderPage, {
      data: await resultData("jp-solo", solo.formulaVersion)
    } as never);

    expect(await screen.findByText("Song")).toBeTruthy();
    expect(screen.queryByText(MULTI_NOTE)).toBeNull();
  });
});
