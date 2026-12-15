import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import GachaDetailPickupCard from "./GachaDetailPickupCard.svelte";
import { createCardFrameLabels } from "#lib/components/card/card-presentation.js";

vi.mock("$app/env/public", () => ({
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  PUBLIC_COMPOSED_CARD_THUMBNAILS: ""
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("GachaDetailPickupCard training presentation", () => {
  it.each([
    ["done", "after_training", "afterTraining"],
    ["not_done", "normal", "normal"],
    [null, "normal", "normal"]
  ])("uses matching artwork and stars for status %s", async (status, artworkState, starState) => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { container, getByAltText } = render(GachaDetailPickupCard, {
      region: "en",
      title: "Pickups",
      weightLabel: "Weight",
      noPickupsLabel: "No pickups",
      cardAltFallbackLabel: "Card {id}",
      cardAltSuffix: "artwork",
      pickupCards: [
        {
          cardId: "1",
          title: "Pickup card",
          assetBundleName: "pickup-card",
          rarityType: "rarity_4",
          initialSpecialTrainingStatus: status,
          attr: "cool",
          weight: null
        }
      ]
    });
    await tick();
    await fireEvent.load(getByAltText("Pickup card artwork"));
    expect(getByAltText("Pickup card artwork").getAttribute("src")).toContain(
      `/sekai-jp-assets/thumbnail/chara/pickup-card_${artworkState}.webp`
    );
    expect(container.querySelectorAll(`image[href$="/rarity_star_${starState}.png"]`)).toHaveLength(
      4
    );
    const otherState = starState === "normal" ? "afterTraining" : "normal";
    expect(container.querySelector(`image[href$="/rarity_star_${otherState}.png"]`)).toBeNull();
  });
});

describe("GachaDetailPickupCard layout", () => {
  const baseProps = {
    region: "jp" as const,
    title: "Pickups",
    weightLabel: "Weight",
    noPickupsLabel: "No pickups",
    cardAltFallbackLabel: "Card {id}",
    cardAltSuffix: "artwork",
    cardFrameLabels: createCardFrameLabels(
      (key) => ({ "cardRarity.rarity_4": "4 stars", cool: "Cool" })[key] ?? key
    )
  };

  it("names the frame's rarity and attribute and shows the card name and weight", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByRole } = render(GachaDetailPickupCard, {
      ...baseProps,
      pickupCards: [
        {
          cardId: "7",
          title: "Pickup card",
          assetBundleName: "pickup-card",
          rarityType: "rarity_4",
          attr: "cool",
          weight: 400
        }
      ]
    });

    const link = getByRole("link");
    expect(link.getAttribute("href")).toBe("/card/jp/7");
    expect(link.querySelector(".sr-only")?.textContent).toBe("4 stars, Cool");
    const caption = link.querySelector('[aria-hidden="true"].truncate');
    expect(caption?.textContent).toBe("Pickup card");
    expect(link.textContent).toContain("Weight 400");
  });

  it("omits the weight line without a weight and shows a placeholder without a card id", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { container, getAllByRole } = render(GachaDetailPickupCard, {
      ...baseProps,
      pickupCards: [
        {
          cardId: "7",
          title: "Pickup card",
          assetBundleName: "pickup-card",
          rarityType: "rarity_4",
          attr: "cool",
          weight: null
        },
        {
          cardId: null,
          title: null,
          assetBundleName: null,
          rarityType: null,
          attr: null,
          weight: null
        }
      ]
    });

    expect(getAllByRole("link")).toHaveLength(1);
    expect(container.textContent).not.toContain("Weight");
    const items = container.querySelectorAll("li");
    expect(items).toHaveLength(2);
    expect(items[1]?.textContent?.trim()).toBe("?");
  });
});
