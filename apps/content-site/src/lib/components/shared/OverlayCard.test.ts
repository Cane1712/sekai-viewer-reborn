import { cleanup, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet } from "svelte";
import OverlayCard from "./OverlayCard.svelte";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {}
  }));
  vi.stubGlobal("IntersectionObserver", undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const baseProps = {
  href: "/gacha/jp/900",
  imageSrc: "https://assets.example.test/banner_gacha900.webp",
  title: "Spark the Pulse Gacha",
  metaLines: ["#900 · 11/30 – 12/10"]
};

describe("OverlayCard", () => {
  it("renders one link whose name carries the chip, title, and meta lines", () => {
    const { getByRole } = render(OverlayCard, {
      ...baseProps,
      chip: { label: "Current Gacha", tone: "current" }
    });

    const link = getByRole("link");
    expect(link.getAttribute("href")).toBe("/gacha/jp/900");
    expect(link.textContent).toContain("Current Gacha");
    expect(getByRole("heading", { level: 2, name: "Spark the Pulse Gacha" })).toBeTruthy();
    expect(link.textContent).toContain("#900 · 11/30 – 12/10");
  });

  it("puts the artwork at its aspect ratio under a neutral scrim", () => {
    const { container } = render(OverlayCard, baseProps);

    const media = container.querySelector(".aspect-488\\/208");
    expect(media).not.toBeNull();
    expect(media?.querySelector("img")?.getAttribute("src")).toContain("banner_gacha900.webp");
    expect(media?.querySelector("img")?.getAttribute("alt")).toBe("");
    const scrim = media?.querySelector('[aria-hidden="true"].bg-linear-to-t');
    expect(scrim?.className).toContain("from-neutral/95");
  });

  it("uses a solid chip at the top start for each tone", () => {
    const { container, rerender } = render(OverlayCard, {
      ...baseProps,
      chip: { label: "Upcoming", tone: "upcoming" }
    });

    const chip = () => container.querySelector(".badge");
    expect(chip()?.className).toContain("badge-info");
    expect(chip()?.className).toContain("inset-s-2.5");

    rerender({ ...baseProps, chip: { label: "Ended", tone: "ended" } });
    expect(chip()?.className).toContain("bg-(--archive-surface-overlay)");

    rerender({ ...baseProps, chip: null });
    expect(chip()).toBeNull();
  });

  it("keeps the title readable without artwork", () => {
    const { container, getByRole } = render(OverlayCard, { ...baseProps, imageSrc: null });

    expect(container.querySelector("img")).toBeNull();
    expect(getByRole("heading", { name: "Spark the Pulse Gacha" })).toBeTruthy();
  });

  it("hides artwork and text while concealed", () => {
    const { container, queryByRole } = render(OverlayCard, {
      ...baseProps,
      chip: { label: "Upcoming", tone: "upcoming" },
      concealed: true
    });

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".badge")).toBeNull();
    expect(queryByRole("heading")).toBeNull();
  });

  it("renders the corner snippet at the top inline-end above the artwork", () => {
    const cornerEnd = createRawSnippet(() => ({ render: () => "<span>Unit</span>" }));
    const { container } = render(OverlayCard, { ...baseProps, cornerEnd });

    const corner = container.querySelector(".inset-e-2\\.5.top-2\\.5");
    expect(corner?.textContent).toBe("Unit");
    expect(corner?.className).toContain("z-10");
  });

  it("drops the corner snippet while concealed", () => {
    const cornerEnd = createRawSnippet(() => ({ render: () => "<span>Unit</span>" }));
    const { container } = render(OverlayCard, { ...baseProps, cornerEnd, concealed: true });

    expect(container.textContent).not.toContain("Unit");
  });
});
