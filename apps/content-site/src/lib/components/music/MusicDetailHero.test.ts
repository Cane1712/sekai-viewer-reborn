import { cleanup, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MusicDetail } from "#lib/domain/music-detail.js";
import MusicDetailHero from "./MusicDetailHero.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const labels = {
  id: "#",
  composer: "Composer",
  arranger: "Arranger",
  lyricist: "Lyricist",
  publishedAt: "Release Date",
  jacketAltSuffix: "jacket",
  imageUnavailable: "Image unavailable",
  close: "Close"
};

const renderHero = (overrides: Partial<MusicDetail> = {}) =>
  render(MusicDetailHero, {
    music: {
      id: "782",
      title: "Pushi",
      assetBundleName: "jacket_s_782",
      categories: ["mv_2d"],
      tags: ["vocaloid", "other"],
      composer: "r-906",
      arranger: "r-906 arr.",
      lyricist: null,
      publishedAt: Date.UTC(2026, 10, 6, 6),
      ...overrides
    } as unknown as MusicDetail,
    region: "jp",
    availableRegions: ["jp"],
    displayLocale: "en",
    labels,
    getCategoryLabel: (value: string) => `category:${value}`,
    getTagLabel: (value: string) => `tag:${value}`
  });

describe("MusicDetailHero", () => {
  it("names the song in the page heading beside its square jacket", () => {
    const { container, getByRole, getByTestId } = renderHero();

    const heading = getByRole("heading", { level: 1, name: "Pushi" });
    expect(getByTestId("music-detail-hero").getAttribute("aria-labelledby")).toBe(heading.id);
    expect(container.querySelector("figure.aspect-square")).toBeTruthy();
    expect(container.querySelector("img")?.getAttribute("src")).toContain(
      "/music/jacket/jacket_s_782/jacket_s_782"
    );
  });

  it("shows the unit tags, the category, and the id as chips, linking known units", () => {
    const { getByRole, getByTestId } = renderHero();

    expect(getByRole("link", { name: "tag:vocaloid" }).getAttribute("href")).toMatch(
      /^\/unit\/jp\//
    );
    expect(() => getByRole("link", { name: "tag:other" })).toThrow();
    const text = getByTestId("music-detail-hero").textContent;
    expect(text).toContain("tag:other");
    expect(text).toContain("category:mv_2d");
    expect(text).toContain("#782");
  });

  it("lists the known credits and release date, skipping missing ones", () => {
    const { getByTestId } = renderHero();

    const terms = Array.from(getByTestId("music-detail-credits").querySelectorAll("dt")).map(
      (term) => term.textContent
    );
    expect(terms).toEqual(["Composer", "Arranger", "Release Date"]);
    expect(getByTestId("music-detail-credits").textContent).toContain("r-906 arr.");
  });

  it("drops the jacket column and the credits when there is nothing to show", () => {
    const { container, queryByTestId } = renderHero({
      assetBundleName: null,
      composer: null,
      arranger: null,
      publishedAt: null
    });

    expect(container.querySelector("figure")).toBeNull();
    expect(container.querySelector(".grid-cols-\\[7rem_minmax\\(0\\,1fr\\)\\]")).toBeNull();
    expect(queryByTestId("music-detail-credits")).toBeNull();
  });
});
