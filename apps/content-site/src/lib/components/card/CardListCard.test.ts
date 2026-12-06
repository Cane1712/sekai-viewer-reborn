import { cleanup, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import CardListCard from "./CardListCard.svelte";
import { createCardFrameLabels } from "./card-presentation";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => ({ mosaickedSpoilerContent: false })
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const props = {
  href: "/card/jp/1",
  region: "en" as const,
  idLabel: "ID",
  spoilerContentLabel: "Spoiler",
  cardListCharacterFallback: "Character",
  cardListReleaseLabel: "Release",
  cardImageAltSuffix: "artwork",
  frameLabels: createCardFrameLabels(
    (key) => ({ "cardRarity.rarity_4": "4 stars", cool: "Cool" })[key] ?? key
  ),
  displayLocale: "en",
  item: {
    id: "1",
    prefix: "Special card",
    assetBundleName: "special-card",
    attr: "cool",
    rarityType: "rarity_4",
    characterId: null,
    characterName: null,
    unit: null,
    supportUnit: null,
    initialSpecialTrainingStatus: "done",
    releaseAt: null,
    archivePublishedAt: null
  }
};

describe("CardListCard trained-only artwork and stars", () => {
  it.each(["grid", "agenda", "comfy"] as const)(
    "shows only trained artwork and one trained star stack in %s view",
    async (viewMode) => {
      vi.stubGlobal("IntersectionObserver", undefined);
      const { container, getAllByAltText } = render(CardListCard, { ...props, viewMode });
      await tick();
      const images = getAllByAltText("Special card artwork");
      expect(images).toHaveLength(1);
      expect(images[0].getAttribute("src")).toContain("after_training.webp");
      expect(
        container.querySelectorAll('image[href$="/rarity_star_afterTraining.png"]')
      ).toHaveLength(4);
      expect(container.querySelector('image[href$="/rarity_star_normal.png"]')).toBeNull();
      expect(container.querySelector(".card-grid-split-stage")).toBeNull();
      expect(container.querySelector(".card-grid-hover-area")).toBeNull();
    }
  );

  it("preserves both artwork states and star stacks for ordinary trainable grid cards", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { container, getAllByAltText } = render(CardListCard, {
      ...props,
      viewMode: "grid",
      item: { ...props.item, initialSpecialTrainingStatus: "not_done" }
    });
    await tick();
    const sources = getAllByAltText("Special card artwork").map((image) =>
      image.getAttribute("src")
    );
    expect(sources).toHaveLength(2);
    expect(sources.some((src) => src?.endsWith("card_normal.webp"))).toBe(true);
    expect(sources.some((src) => src?.endsWith("card_after_training.webp"))).toBe(true);
    expect(container.querySelectorAll('image[href$="/rarity_star_normal.png"]')).toHaveLength(4);
    expect(
      container.querySelectorAll('image[href$="/rarity_star_afterTraining.png"]')
    ).toHaveLength(4);
    expect(container.querySelector(".card-grid-split-stage")).not.toBeNull();
  });
});

describe("CardListCard link label", () => {
  it("names the rarity and attribute that the frame shows as icons", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByRole } = render(CardListCard, { ...props, viewMode: "grid" });

    expect(getByRole("link").getAttribute("aria-label")).toBe("Special card ID1, 4 stars, Cool");
  });

  it("keeps the plain label when rarity and attribute are unknown", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByRole } = render(CardListCard, {
      ...props,
      viewMode: "grid",
      item: { ...props.item, attr: null, rarityType: null }
    });

    expect(getByRole("link").getAttribute("aria-label")).toBe("Special card ID1");
  });
});

describe("CardListCard grid copy", () => {
  it("shows one title line and a row with the character and the ID", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByRole } = render(CardListCard, {
      ...props,
      viewMode: "grid",
      item: { ...props.item, characterId: 12, characterName: "Toya", unit: "street" }
    });

    const title = getByRole("heading", { level: 2, name: "Special card" });
    expect(title.className).toContain("truncate");
    const meta = title.nextElementSibling as HTMLElement;
    expect(meta.textContent?.replace(/\s+/g, " ").trim()).toBe("Toya ID1");
    expect(meta.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it("falls back to the character label without an avatar", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByRole } = render(CardListCard, { ...props, viewMode: "grid" });

    const meta = getByRole("heading", { level: 2 }).nextElementSibling as HTMLElement;
    expect(meta.textContent?.replace(/\s+/g, " ").trim()).toBe("Character ID1");
    expect(meta.querySelector('[aria-hidden="true"]')).toBeNull();
  });
});

describe("CardListCard unit badges", () => {
  it("shows the unit badge in the grid row and names the unit in the link", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByRole } = render(CardListCard, {
      ...props,
      viewMode: "grid",
      getUnitLabel: (unit: string) => ({ street: "Vivid BAD SQUAD" })[unit] ?? unit,
      item: { ...props.item, characterId: 12, characterName: "Toya", unit: "street" }
    });

    const meta = getByRole("heading", { level: 2 }).nextElementSibling as HTMLElement;
    expect(meta.querySelectorAll('img[src*="street"]')).toHaveLength(1);
    expect(getByRole("link").getAttribute("aria-label")).toBe(
      "Special card ID1, 4 stars, Cool, Vivid BAD SQUAD"
    );
  });

  it("adds the support unit for virtual singer cards", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByRole } = render(CardListCard, {
      ...props,
      viewMode: "grid",
      item: { ...props.item, characterId: 21, unit: "piapro", supportUnit: "light_sound" }
    });

    const meta = getByRole("heading", { level: 2 }).nextElementSibling as HTMLElement;
    expect(meta.querySelectorAll("img").length).toBeGreaterThanOrEqual(3);
    expect(getByRole("link").getAttribute("aria-label")).toBe(
      "Special card ID1, 4 stars, Cool, Piapro, Light Sound"
    );
  });
});
