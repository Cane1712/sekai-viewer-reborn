import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BannerListCard from "./banner-list-card.svelte";

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const baseProps = {
  href: "/gacha/jp/900",
  bannerSrc: "https://assets.example.test/banner_gacha900.webp",
  title: "Spark the Pulse Gacha",
  idText: "#900",
  meta: ["11/30 – 12/10"]
};

describe("BannerListCard", () => {
  it("renders one link whose name carries the title, status, and meta line", () => {
    const { getByRole } = render(BannerListCard, {
      ...baseProps,
      status: { label: "Current Gacha", tone: "current" }
    });

    const link = getByRole("link");
    expect(link.getAttribute("href")).toBe("/gacha/jp/900");
    expect(getByRole("heading", { level: 2, name: "Spark the Pulse Gacha" })).toBeTruthy();
    expect(link.textContent).toContain("Current Gacha");
    expect(link.textContent).toContain("11/30 – 12/10");
  });

  it("shows the ID line above the title row but after it in the DOM, out of the meta line", () => {
    const { getByRole } = render(BannerListCard, baseProps);

    const titleRow = getByRole("heading", { level: 2 }).parentElement;
    const idLine = titleRow?.nextElementSibling;
    expect(titleRow?.previousElementSibling).toBeNull();
    expect(idLine?.textContent).toBe("#900");
    expect(idLine?.className).toContain("order-first");
    expect(idLine?.className).toContain("tabular-nums");
    expect(idLine?.className).toContain("h-lh");
    expect(idLine?.nextElementSibling?.textContent).not.toContain("#900");
    // The name starts with the title and carries the ID once.
    const text = getByRole("link").textContent ?? "";
    expect(text.trim().startsWith("Spark the Pulse Gacha")).toBe(true);
    expect(text.match(/#900/g)).toHaveLength(1);
  });

  it("has no ID line without an ID", () => {
    const { getByRole } = render(BannerListCard, { ...baseProps, idText: undefined });

    const titleRow = getByRole("heading", { level: 2 }).parentElement;
    expect(titleRow?.previousElementSibling).toBeNull();
    expect(titleRow?.nextElementSibling?.className).not.toContain("order-first");
  });

  it("keeps the ID line's space but hides it when the title already is the ID", () => {
    const { getByRole } = render(BannerListCard, { ...baseProps, title: "#900" });

    const idLine = getByRole("heading", { level: 2 }).parentElement?.nextElementSibling;
    expect(idLine?.className).toContain("order-first");
    expect(idLine?.className).toContain("invisible");
    expect(idLine?.className).toContain("h-lh");
  });

  it("shows the banner whole at its aspect ratio with nothing drawn over it", () => {
    const { container } = render(BannerListCard, { ...baseProps, bannerClass: "aspect-33/10" });

    const banner = container.querySelector(".aspect-33\\/10");
    const image = banner?.querySelector("img");
    expect(image?.getAttribute("src")).toContain("banner_gacha900.webp");
    expect(image?.getAttribute("alt")).toBe("");
    expect(image?.className).toContain("object-cover");
    expect(banner?.textContent?.trim()).toBe("");
    expect(container.querySelector(".bg-linear-to-t")).toBeNull();
  });

  it("puts the status chip first on the meta line, with a tone per status", () => {
    const { container, rerender } = render(BannerListCard, {
      ...baseProps,
      status: { label: "Upcoming", tone: "upcoming" }
    });

    const chip = () => container.querySelector(".badge");
    expect(chip()?.className).toContain("badge-info");
    expect(chip()?.parentElement?.firstElementChild).toBe(chip());
    expect(chip()?.nextElementSibling?.textContent).toBe("11/30 – 12/10");

    rerender({ ...baseProps, status: { label: "Current", tone: "current" } });
    expect(chip()?.className).toContain("badge-success");

    rerender({ ...baseProps, status: null });
    expect(chip()).toBeNull();
  });

  it("drops empty meta parts", () => {
    const { getByRole } = render(BannerListCard, { ...baseProps, meta: ["12/10", "", null] });

    expect(getByRole("link").textContent).toContain("12/10");
    expect(getByRole("link").textContent).not.toContain("·");
  });

  it("renders the trailing snippet at the end of the title row", () => {
    const trailing = createRawSnippet(() => ({ render: () => "<span>Unit</span>" }));
    const { getByRole } = render(BannerListCard, { ...baseProps, trailing });

    const heading = getByRole("heading", { level: 2 });
    expect(heading.nextElementSibling?.textContent).toBe("Unit");
  });

  it("falls back to the given image, then to the plain surface without a failure icon", async () => {
    vi.useFakeTimers();
    try {
      const { container } = render(BannerListCard, {
        ...baseProps,
        bannerFallbackSrc: "https://assets.example.test/logo.webp"
      });
      const failCurrentImage = async (): Promise<void> => {
        await fireEvent.error(container.querySelector("img")!);
        await vi.advanceTimersByTimeAsync(30_000);
        await tick();
      };

      for (let step = 0; step < 10; step += 1) {
        if (container.querySelector("img")?.getAttribute("src")?.includes("logo.webp")) break;
        await failCurrentImage();
      }
      expect(container.querySelector("img")?.getAttribute("src")).toContain("logo.webp");

      for (let step = 0; step < 10; step += 1) {
        const image = container.querySelector("img");
        if (!image || image.classList.contains("sr-only")) break;
        await failCurrentImage();
      }
      const visibleImage = container.querySelector("img:not(.sr-only)");
      expect(visibleImage).toBeNull();
      expect(container.querySelector("svg")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a plain surface without a banner", () => {
    const { container, getByRole } = render(BannerListCard, { ...baseProps, bannerSrc: null });

    expect(container.querySelector("img")).toBeNull();
    expect(getByRole("heading", { name: "Spark the Pulse Gacha" })).toBeTruthy();
  });

  it("hides the banner and text but renders the overlay while concealed", () => {
    const overlay = createRawSnippet(() => ({ render: () => "<span>Spoiler</span>" }));
    const trailing = createRawSnippet(() => ({ render: () => "<span>Unit</span>" }));
    const { container, getByRole, queryByRole } = render(BannerListCard, {
      ...baseProps,
      status: { label: "Upcoming", tone: "upcoming" },
      trailing,
      overlay,
      concealed: true
    });

    expect(container.querySelector("img")).toBeNull();
    expect(queryByRole("heading")).toBeNull();
    const link = getByRole("link");
    expect(link.textContent).not.toContain("Spark the Pulse Gacha");
    expect(link.textContent).not.toContain("#900");
    // The ID line keeps its one-line space while concealed.
    expect(container.querySelector(".h-lh.tabular-nums")).toBeTruthy();
    expect(link.textContent).not.toContain("Upcoming");
    expect(link.textContent).not.toContain("Unit");
    expect(link.textContent).toContain("Spoiler");
  });

  it("renders a button without a heading when there is no href", async () => {
    const onclick = vi.fn();
    const { getByRole, queryByRole } = render(BannerListCard, {
      ...baseProps,
      href: undefined,
      onclick
    });

    const button = getByRole("button", { name: /Spark the Pulse Gacha/ });
    expect(button.getAttribute("type")).toBe("button");
    expect(queryByRole("link")).toBeNull();
    expect(queryByRole("heading")).toBeNull();
    await fireEvent.click(button);
    expect(onclick).toHaveBeenCalledOnce();
  });
});
