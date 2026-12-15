import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import CardListCard from "./CardListCard.svelte";
import { createCardFrameLabels } from "./card-presentation";

const publicEnv = vi.hoisted(() => ({ PUBLIC_COMPOSED_CARD_THUMBNAILS: "" }));
vi.mock("$app/env/public", () => ({
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  get PUBLIC_COMPOSED_CARD_THUMBNAILS() {
    return publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS;
  }
}));

const displaySettings = vi.hoisted(() => ({ mosaickedSpoilerContent: false }));

vi.mock("#lib/settings/content-display.js", () => ({
  getContentDisplaySettings: () => displaySettings
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  displaySettings.mosaickedSpoilerContent = false;
});

const props = {
  href: "/card/jp/1",
  region: "en" as const,
  idLabel: "ID",
  spoilerContentLabel: "Spoiler",
  cardListCharacterFallback: "Character",
  cardListReleaseLabel: "Release",
  cardImageAltSuffix: "artwork",
  supportUnitLabel: "Support unit",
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
      await fireEvent.load(images[0]);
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
    for (const image of getAllByAltText("Special card artwork")) {
      await fireEvent.load(image);
    }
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

describe("CardListCard composed thumbnails", () => {
  afterEach(() => {
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "";
  });

  it.each(["agenda", "comfy"] as const)(
    "draws one composed picture in %s view while the switch is on",
    async (viewMode) => {
      publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
      vi.stubGlobal("IntersectionObserver", undefined);
      const { container, getAllByAltText } = render(CardListCard, {
        ...props,
        viewMode,
        item: { ...props.item, assetBundleName: "res001_no001" }
      });
      await tick();
      const images = getAllByAltText("Special card artwork");
      expect(images.map((image) => image.getAttribute("src"))).toEqual([
        "/img/card/thumbnail/en/res001_no001_after_training.webp?r=4&a=cool&v=1"
      ]);
      expect(container.querySelector("svg image")).toBeNull();
    }
  );

  it("keeps the layered grid art, which is not a square thumbnail", async () => {
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getAllByAltText } = render(CardListCard, {
      ...props,
      viewMode: "grid",
      item: { ...props.item, assetBundleName: "res001_no001" }
    });
    await tick();
    for (const image of getAllByAltText("Special card artwork")) {
      expect(image.getAttribute("src")).not.toContain("/img/");
    }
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
  it("shows the ID line above one title line, then a row with the character", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByRole } = render(CardListCard, {
      ...props,
      viewMode: "grid",
      item: { ...props.item, characterId: 12, characterName: "Toya", unit: "street" }
    });

    const title = getByRole("heading", { level: 2, name: "Special card" });
    expect(title.className).toContain("truncate");
    expect(title.previousElementSibling?.textContent?.trim()).toBe("ID1");
    expect(title.parentElement?.tagName).toBe("HGROUP");
    const meta = title.parentElement?.nextElementSibling as HTMLElement;
    expect(meta.textContent?.replace(/\s+/g, " ").trim()).toBe("Toya");
    expect(meta.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it("falls back to the character label without an avatar", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByRole } = render(CardListCard, { ...props, viewMode: "grid" });

    const meta = getByRole("heading", { level: 2 }).parentElement
      ?.nextElementSibling as HTMLElement;
    expect(meta.textContent?.replace(/\s+/g, " ").trim()).toBe("Character");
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

    const meta = getByRole("heading", { level: 2 }).parentElement
      ?.nextElementSibling as HTMLElement;
    expect(meta.querySelectorAll('img[src*="street"]')).toHaveLength(1);
    expect(getByRole("link").getAttribute("aria-label")).toBe(
      "Special card ID1, 4 stars, Cool, Vivid BAD SQUAD"
    );
  });

  it.each(["grid", "agenda", "comfy"] as const)(
    "puts the support unit on the unit badge's corner for virtual singer cards in %s view",
    (viewMode) => {
      vi.stubGlobal("IntersectionObserver", undefined);
      const { container, getByRole } = render(CardListCard, {
        ...props,
        viewMode,
        item: { ...props.item, characterId: 21, unit: "piapro", supportUnit: "light_sound" }
      });

      const supportBadge = container
        .querySelector('img[src*="light_sound"]')
        ?.closest(".unit-icon-frame") as HTMLElement;
      expect(supportBadge.className).toContain("absolute!");
      expect(supportBadge.className).toContain("-end-3");
      expect(supportBadge.parentElement?.querySelector('img[src*="piapro"]')).not.toBeNull();
      expect(getByRole("link").getAttribute("aria-label")).toBe(
        "Special card ID1, 4 stars, Cool, Piapro, Support unit: Light Sound"
      );
    }
  );
});

describe("CardListCard bodies inside the shared tile", () => {
  it.each([
    ["agenda", "line-clamp-2 text-base/snug"],
    ["comfy", "line-clamp-2 text-sm/snug"]
  ] as const)("renders the %s layout in place of the grid art", (viewMode, titleClass) => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { container, getByRole } = render(CardListCard, { ...props, viewMode });

    expect(getByRole("link").querySelector("article.card-hover-lift")).not.toBeNull();
    expect(container.querySelector(".card-grid-stage")).toBeNull();
    expect(getByRole("heading", { level: 2, name: "Special card" }).className).toContain(
      titleClass
    );
  });

  it("adds the agenda minimum height to the card surface", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByRole } = render(CardListCard, { ...props, viewMode: "agenda" });

    expect(getByRole("link").querySelector("article")?.className).toContain("min-h-34");
  });
});

describe("CardListCard spoiler placeholder", () => {
  const spoilerItem = { ...props.item, releaseAt: Date.now() + 86_400_000 };

  const renderSpoiler = () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    displaySettings.mosaickedSpoilerContent = true;
    vi.useFakeTimers();
    return render(CardListCard, { ...props, viewMode: "grid", item: spoilerItem });
  };

  it("covers an unreleased grid card with the placeholder", () => {
    const { container, getByText } = renderSpoiler();

    expect(getByText("Spoiler")).toBeTruthy();
    expect(container.querySelector(".archive-card-placeholder.aspect-video")).not.toBeNull();
    expect(container.querySelector(".card-grid-stage")).toBeNull();
    // The placeholder copy keeps the tile's ID, title, and character lines.
    expect(container.querySelectorAll(".card-body > .archive-card-sheen")).toHaveLength(3);
  });

  it("reveals the card on a plain click instead of following the link", async () => {
    const { container, getByRole } = renderSpoiler();

    const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    getByRole("link").dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    await vi.advanceTimersByTimeAsync(200);
    expect(container.querySelector(".archive-card-placeholder")).toBeNull();
    expect(container.querySelector(".card-grid-stage")).not.toBeNull();
  });

  it("reveals the card with Enter", async () => {
    const { container, getByRole } = renderSpoiler();

    await fireEvent.keyDown(getByRole("link"), { key: "Enter" });
    await vi.advanceTimersByTimeAsync(200);

    expect(container.querySelector(".archive-card-placeholder")).toBeNull();
    expect(container.querySelector(".card-grid-stage")).not.toBeNull();
  });
});
