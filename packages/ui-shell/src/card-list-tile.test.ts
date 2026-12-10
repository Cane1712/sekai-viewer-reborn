import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { createRawSnippet, tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import CardListTile from "./card-list-tile.svelte";
import type { CardListTileProps } from "./card-list-tile.types";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const baseProps: CardListTileProps = {
  href: "/card/jp/1",
  title: "Special card",
  imageAlt: "Special card artwork",
  rarityType: "rarity_4",
  attr: "cool",
  initialSpecialTrainingStatus: null,
  normalArt: { src: "https://assets.test/card_normal.webp", fallbackSrc: null },
  trainedArt: { src: "https://assets.test/card_after_training.webp", fallbackSrc: null },
  characterId: 12,
  characterName: "Toya",
  characterAvatarSrc: "/chr_ts/chr_ts_12_g1.png",
  unit: "street",
  idText: "#1"
};

const renderVisible = async (props: Partial<CardListTileProps> = {}) => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const result = render(CardListTile, { ...baseProps, ...props });
  await tick();
  return result;
};

const loadArt = async (container: HTMLElement): Promise<void> => {
  for (const image of container.querySelectorAll('img[alt="Special card artwork"]')) {
    await fireEvent.load(image);
  }
};

const imageSources = (container: HTMLElement): (string | null)[] =>
  Array.from(container.querySelectorAll('img[alt="Special card artwork"]'), (image) =>
    image.getAttribute("src")
  );

describe("CardListTile", () => {
  it("is one link with the given name around the card surface", async () => {
    const { getByRole } = await renderVisible({ ariaLabel: "Special card #1, 4 stars, Cool" });

    const link = getByRole("link");
    expect(link.getAttribute("href")).toBe("/card/jp/1");
    expect(link.getAttribute("aria-label")).toBe("Special card #1, 4 stars, Cool");
    expect(link.querySelector("article.card-hover-lift")).not.toBeNull();
  });

  it("splits normal and trained art with both star columns for trainable cards", async () => {
    const { container } = await renderVisible();
    await loadArt(container);

    expect(imageSources(container)).toEqual([
      "https://assets.test/card_normal.webp",
      "https://assets.test/card_after_training.webp"
    ]);
    expect(container.querySelectorAll(".card-grid-hover-area")).toHaveLength(2);
    expect(container.querySelectorAll('image[href$="/rarity_star_normal.png"]')).toHaveLength(4);
    expect(
      container.querySelectorAll('image[href$="/rarity_star_afterTraining.png"]')
    ).toHaveLength(4);
    expect(container.querySelector('img[src$="/cardFrame_L_4.png"]')).not.toBeNull();
  });

  it("shows only the trained art for trained-only cards", async () => {
    const { container } = await renderVisible({ initialSpecialTrainingStatus: "done" });

    expect(imageSources(container)).toEqual(["https://assets.test/card_after_training.webp"]);
    expect(container.querySelector(".card-grid-hover-area")).toBeNull();
    expect(container.querySelector('image[href$="/rarity_star_normal.png"]')).toBeNull();
  });

  it("shows one artwork for cards that cannot be trained", async () => {
    const { container } = await renderVisible({ rarityType: "rarity_2", trainedArt: null });

    expect(imageSources(container)).toEqual(["https://assets.test/card_normal.webp"]);
    expect(container.querySelector(".card-grid-split-stage")).toBeNull();
  });

  it("draws the frame at once and keeps the placeholder until every artwork has loaded", async () => {
    const { container } = await renderVisible();
    const [normal, trained] = container.querySelectorAll('img[alt="Special card artwork"]');

    expect(container.querySelector(".card-grid-image-container .skeleton")).not.toBeNull();
    expect(container.querySelector('img[src$="/cardFrame_L_4.png"]')).not.toBeNull();
    expect(container.querySelector('image[href*="icon_attribute_cool"]')).not.toBeNull();
    expect(normal?.classList.contains("opacity-0")).toBe(true);

    await fireEvent.load(normal!);
    expect(container.querySelector(".card-grid-image-container .skeleton")).not.toBeNull();

    await fireEvent.load(trained!);
    expect(container.querySelector(".card-grid-image-container .skeleton")).toBeNull();
    expect(container.querySelector('img[src$="/cardFrame_L_4.png"]')).not.toBeNull();
    expect(normal?.classList.contains("opacity-0")).toBe(false);
  });

  it("drops the placeholder once one half has loaded and the other has finally failed", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({ status: 404 } as Response);
    const { container } = await renderVisible({
      normalArt: { src: "/card_normal.webp", fallbackSrc: null },
      trainedArt: { src: "/card_after_training.webp", fallbackSrc: null }
    });
    const [normal, trained] = container.querySelectorAll('img[alt="Special card artwork"]');

    await fireEvent.load(normal!);
    await fireEvent.error(trained!);
    await Promise.resolve();
    await tick();

    expect(fetchMock).toHaveBeenCalled();
    expect(container.querySelector(".card-grid-image-container .skeleton")).toBeNull();
    expect(container.querySelector('img[src$="/cardFrame_L_4.png"]')).not.toBeNull();
    expect(container.querySelector('image[href*="icon_attribute_cool"]')).not.toBeNull();
    expect(
      container.querySelectorAll('image[href$="/rarity_star_afterTraining.png"]')
    ).toHaveLength(4);
    fetchMock.mockRestore();
  });

  it("shows a placeholder, not the title, before the art scrolls into view", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      }
    );
    const { container } = render(CardListTile, baseProps);

    const placeholder = container.querySelector(".card-grid-image-container .skeleton");
    expect(placeholder).not.toBeNull();
    // Off-screen tiles keep their placeholder still.
    expect(placeholder?.classList.contains("animate-none")).toBe(true);
    // The frame and attribute do not wait for the tile to be in view.
    expect(container.querySelector('img[src$="/cardFrame_L_4.png"]')).not.toBeNull();
    expect(container.querySelector('image[href*="icon_attribute_cool"]')).not.toBeNull();
    expect(container.querySelector(".card-grid-image-container")?.textContent?.trim()).toBe("");
  });

  it("shows the title in place of missing art", async () => {
    const { container } = await renderVisible({ normalArt: null, trainedArt: null });

    expect(imageSources(container)).toEqual([]);
    expect(container.querySelector(".card-grid-image-container")?.textContent?.trim()).toBe(
      "Special card"
    );
  });

  it("waits for the tile to scroll into view before loading art", () => {
    const observe = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe = observe;
        disconnect = vi.fn();
      }
    );
    const { container } = render(CardListTile, baseProps);

    // The tile observes its art stage (lazy avatar and badge images observe themselves).
    expect(observe).toHaveBeenCalledWith(container.querySelector(".card-grid-content"));
    expect(imageSources(container)).toEqual([]);
  });

  it("hides new art again until the tile is back in view", async () => {
    const callbacks: IntersectionObserverCallback[] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          callbacks.push(callback);
        }
        observe = vi.fn();
        disconnect = vi.fn();
      }
    );
    const intersect = async (): Promise<void> => {
      callbacks.at(-1)?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver
      );
      await tick();
    };
    const props = { ...baseProps, rarityType: "rarity_2", trainedArt: null };
    const { container, rerender } = render(CardListTile, props);

    await intersect();
    expect(imageSources(container)).toEqual(["https://assets.test/card_normal.webp"]);

    await rerender({
      ...props,
      normalArt: { src: "https://assets.test/other_normal.webp", fallbackSrc: null }
    });
    expect(imageSources(container)).toEqual([]);

    await intersect();
    expect(imageSources(container)).toEqual(["https://assets.test/other_normal.webp"]);
  });

  it("adds extra link attributes without replacing its own", async () => {
    const { getByRole } = await renderVisible({
      linkAttributes: { "aria-haspopup": "dialog" }
    });

    const link = getByRole("link");
    expect(link.getAttribute("aria-haspopup")).toBe("dialog");
    expect(link.getAttribute("href")).toBe("/card/jp/1");
  });

  it("shows the ID line above one title line, then the character and unit badge", async () => {
    const { getByRole } = await renderVisible();

    const title = getByRole("heading", { level: 2, name: "Special card" });
    expect(title.className).toContain("truncate");
    const id = title.previousElementSibling as HTMLElement;
    expect(id.textContent?.trim()).toBe("#1");
    expect(id.className).toContain("tabular-nums");
    expect(title.parentElement?.tagName).toBe("HGROUP");
    const meta = title.parentElement?.nextElementSibling as HTMLElement;
    expect(meta.textContent?.replace(/\s+/g, " ").trim()).toBe("Toya");
    expect(meta.querySelector('img[src="/chr_ts/chr_ts_12_g1.png"]')).not.toBeNull();
    expect(meta.querySelectorAll('img[src*="street"]')).toHaveLength(1);
  });

  it("puts a virtual singer card's support unit on the unit badge's corner", async () => {
    const { getByRole } = await renderVisible({ unit: "piapro", supportUnit: "light_sound" });

    const meta = getByRole("heading", { level: 2 }).parentElement
      ?.nextElementSibling as HTMLElement;
    const unitImage = meta.querySelector('img[src*="piapro"]');
    const supportBadge = meta
      .querySelector('img[src*="light_sound"]')
      ?.closest(".unit-icon-frame") as HTMLElement;
    const pair = supportBadge.parentElement as HTMLElement;
    expect(pair.contains(unitImage)).toBe(true);
    expect(pair.className).toContain("me-2.5");
    expect(supportBadge.className).toContain("absolute!");
    expect(supportBadge.className).toContain("-end-3");
    expect(supportBadge.className).toContain("scale-75");
    expect(supportBadge.className).toContain("ring-(--archive-surface-raised)");
  });

  it("leaves out the avatar when the character is unknown", async () => {
    const { getByRole } = await renderVisible({ characterId: null, characterName: "Character" });

    const meta = getByRole("heading", { level: 2 }).parentElement
      ?.nextElementSibling as HTMLElement;
    expect(meta.querySelector('img[src*="chr_ts"]')).toBeNull();
  });

  it("renders a replacement body inside the same card surface", async () => {
    const body = createRawSnippet(() => ({ render: () => "<p>Other layout</p>" }));
    const { container, getByRole } = await renderVisible({ body, class: "min-h-34" });

    const article = getByRole("link").querySelector("article");
    expect(article?.className).toContain("min-h-34");
    expect(article?.textContent?.trim()).toBe("Other layout");
    expect(container.querySelector(".card-grid-stage")).toBeNull();
  });

  it("passes clicks to the caller", async () => {
    const onclick = vi.fn((event: MouseEvent) => event.preventDefault());
    const { getByRole } = await renderVisible({ onclick });

    await fireEvent.click(getByRole("link"));
    expect(onclick).toHaveBeenCalledTimes(1);
  });
});
