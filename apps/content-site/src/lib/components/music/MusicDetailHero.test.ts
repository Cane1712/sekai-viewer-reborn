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
  close: "Close",
  regionLimited: "Exclusive",
  regionLimitedHint: "Not on the Japanese server"
};

const renderHero = (
  overrides: Partial<MusicDetail> = {},
  availability: {
    availableRegions?: ("jp" | "en" | "tw" | "kr" | "cn")[];
    regionLimited?: boolean | null;
  } = {}
) =>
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
    ...availability,
    getCategoryLabel: (value: string) => `category:${value}`,
    getTagLabel: (value: string) => `tag:${value}`
  });

describe("MusicDetailHero", () => {
  it("names the song in the page heading beside its square jacket", () => {
    const { container, getByRole, getByTestId, queryByRole } = renderHero();

    const heading = getByRole("heading", { level: 1, name: "Pushi" });
    expect(getByTestId("music-detail-hero").getAttribute("aria-labelledby")).toBe(heading.id);
    expect(container.querySelector("figure.aspect-square")).toBeTruthy();
    expect(getByTestId("music-detail-hero").className).toContain("rounded-3xl");
    // The song has no gallery: the jacket opens its own preview.
    expect(queryByRole("button", { name: /gallery/i })).toBeNull();
    expect(getByRole("button", { name: "Pushi jacket" })).toBeTruthy();
    expect(container.querySelector("figure img")?.getAttribute("src")).toContain(
      "/music/jacket/jacket_s_782/jacket_s_782"
    );
  });

  it("enlarges the same jacket, unblurred, into the decorative stage backdrop under the scrim", () => {
    const { container, getByTestId } = renderHero();

    const backdrop = getByTestId("detail-hero-backdrop");
    expect(backdrop.getAttribute("aria-hidden")).toBe("true");
    const art = backdrop.querySelector("img");
    expect(art?.getAttribute("src")).toBe(
      container.querySelector("figure img")?.getAttribute("src")
    );
    expect(art?.className).toContain("object-cover");
    expect(art?.className).not.toContain("blur");
    // The scrim holds behind the text from md instead of fading to bare art.
    expect(backdrop.querySelector(".md\\:to-\\(--archive-surface-default\\)\\/50")).toBeTruthy();
    // The sharp jacket stays beside the text while the backdrop is shown.
    expect(backdrop.nextElementSibling?.className).toContain("md:grid-cols-[16rem_minmax(0,1fr)]");
    expect(backdrop.nextElementSibling?.querySelector("figure.aspect-square")).toBeTruthy();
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

  it("tags a region-exclusive song with the servers that have it, in region order", () => {
    const { getByTestId } = renderHero(
      {},
      { availableRegions: ["tw", "en", "kr"], regionLimited: true }
    );

    const tag = getByTestId("music-region-limited");
    // The hint is screen-reader text too, so its meaning does not depend on hover.
    expect(tag.textContent?.trim()).toBe("Exclusive · EN / TW / KR, Not on the Japanese server");
    expect(tag.querySelector(".sr-only")?.textContent).toBe(", Not on the Japanese server");
    expect(tag.getAttribute("title")).toBe("Not on the Japanese server");
  });

  it("shows no region tag unless the song is region-exclusive", () => {
    const plain = renderHero();
    expect(plain.queryByTestId("music-region-limited")).toBeNull();
    plain.unmount();

    const notLimited = renderHero({}, { availableRegions: ["jp", "en"], regionLimited: false });
    expect(notLimited.queryByTestId("music-region-limited")).toBeNull();
    notLimited.unmount();

    // Unknown exclusivity (JP data not ready, or the lookup failed) shows nothing either.
    const unknown = renderHero({}, { availableRegions: ["en"], regionLimited: null });
    expect(unknown.queryByTestId("music-region-limited")).toBeNull();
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
    expect(queryByTestId("detail-hero-backdrop")).toBeNull();
    expect(container.querySelector(".grid-cols-\\[7rem_minmax\\(0\\,1fr\\)\\]")).toBeNull();
    expect(queryByTestId("music-detail-credits")).toBeNull();
  });
});
