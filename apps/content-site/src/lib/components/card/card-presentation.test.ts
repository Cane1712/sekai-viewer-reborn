import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardThumbnail } from "@platform/ui-shell";
import {
  createCardFrameLabels,
  getCardAttrIconPath,
  getCardFrameLabel,
  getCardThumbnailPresentation,
  isTrainedOnlyCard,
  resolveCardTrained
} from "./card-presentation";

const publicEnv = vi.hoisted(() => ({ PUBLIC_COMPOSED_CARD_THUMBNAILS: "" }));
vi.mock("$app/env/public", () => ({
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  get PUBLIC_COMPOSED_CARD_THUMBNAILS() {
    return publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS;
  }
}));

afterEach(cleanup);

describe("card training presentation", () => {
  it.each(["rarity_3", "rarity_4"])(
    "uses after-training assets and stars for trained-only %s cards",
    async (rarityType) => {
      const card = {
        rarityType,
        assetBundleName: "special-card",
        initialSpecialTrainingStatus: "done",
        attr: "cool"
      };
      const presentation = getCardThumbnailPresentation(card, "en", false);
      expect(presentation.src).toContain(
        "/sekai-jp-assets/thumbnail/chara/special-card_after_training.webp"
      );
      expect(presentation.fallbackSrc).toContain(
        "/sekai-en-assets/thumbnail/chara/special-card_after_training.webp"
      );
      expect(presentation.trained).toBe(true);

      const rarityCount = rarityType === "rarity_3" ? 3 : 4;
      const { container, getByAltText } = render(CardThumbnail, {
        ...presentation,
        rarityType,
        rarityCount,
        alt: "Special card",
        loadMode: "immediate"
      });
      await fireEvent.load(getByAltText("Special card"));
      expect(getByAltText("Special card").getAttribute("src")).toBe(presentation.src);
      expect(
        container.querySelectorAll('image[href$="/rarity_star_afterTraining.png"]')
      ).toHaveLength(rarityCount);
      expect(container.querySelector('image[href$="/rarity_star_normal.png"]')).toBeNull();
    }
  );

  it.each([false, true])("preserves ordinary cards' selected trained=%s state", async (trained) => {
    const card = {
      rarityType: "rarity_4",
      assetBundleName: "ordinary-card",
      initialSpecialTrainingStatus: "not_done",
      attr: "cool"
    };
    const presentation = getCardThumbnailPresentation(card, "jp", trained);
    expect(presentation.trained).toBe(trained);
    expect(presentation.src).toContain(
      `ordinary-card_${trained ? "after_training" : "normal"}.webp`
    );
    expect(presentation.fallbackSrc).toBeNull();
    const { container, getByAltText } = render(CardThumbnail, {
      ...presentation,
      rarityType: card.rarityType,
      rarityCount: 4,
      alt: "Ordinary card",
      loadMode: "immediate"
    });
    await fireEvent.load(getByAltText("Ordinary card"));
    expect(
      container.querySelectorAll(
        `image[href$="/rarity_star_${trained ? "afterTraining" : "normal"}.png"]`
      )
    ).toHaveLength(4);
  });

  it.each(["rarity_1", "rarity_2", "rarity_birthday", null])(
    "does not force %s into after-training state even with a done marker",
    (rarityType) => {
      const card = { rarityType, initialSpecialTrainingStatus: "done" };
      expect(isTrainedOnlyCard(card)).toBe(false);
      expect(resolveCardTrained(card, false)).toBe(false);
      expect(resolveCardTrained(card, true)).toBe(true);
    }
  );

  it.each([undefined, null, "not_done"])(
    "does not force an absent/non-done marker %s",
    (status) => {
      expect(
        resolveCardTrained({ rarityType: "rarity_4", initialSpecialTrainingStatus: status })
      ).toBe(false);
    }
  );

  it("keeps missing artwork nullable while retaining the trained star state", () => {
    expect(
      getCardThumbnailPresentation(
        {
          rarityType: "rarity_4",
          initialSpecialTrainingStatus: "done",
          assetBundleName: null,
          attr: "cool"
        },
        "en"
      )
    ).toEqual({ src: null, fallbackSrc: null, trained: true, composedSrc: null });
  });

  it("adds the composed picture of the same artwork state only while the switch is on", () => {
    const card = {
      rarityType: "rarity_4",
      initialSpecialTrainingStatus: "done",
      assetBundleName: "res001_no001",
      attr: "cool"
    };
    expect(getCardThumbnailPresentation(card, "en").composedSrc).toBeNull();

    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
    try {
      expect(getCardThumbnailPresentation(card, "en")).toEqual({
        src: "https://assets.example.test/sekai-jp-assets/thumbnail/chara/res001_no001_after_training.webp",
        fallbackSrc:
          "https://assets.example.test/sekai-en-assets/thumbnail/chara/res001_no001_after_training.webp",
        trained: true,
        composedSrc: "/img/card/thumbnail/en/res001_no001_after_training.webp?r=4&a=cool&v=1"
      });
    } finally {
      publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "";
    }
  });

  it.each([false, true])(
    "preserves the birthday icon with caller-selected trained=%s",
    async (trained) => {
      const presentation = getCardThumbnailPresentation(
        {
          rarityType: "rarity_birthday",
          initialSpecialTrainingStatus: "done",
          assetBundleName: "birthday-card",
          attr: "cool"
        },
        "jp",
        trained
      );
      const { container, getByAltText } = render(CardThumbnail, {
        ...presentation,
        rarityType: "rarity_birthday",
        alt: "Birthday card",
        loadMode: "immediate"
      });
      await fireEvent.load(getByAltText("Birthday card"));
      expect(presentation.src).toContain(
        `birthday-card_${trained ? "after_training" : "normal"}.webp`
      );
      expect(container.querySelectorAll('image[href$="/rarity_birthday.png"]')).toHaveLength(1);
      expect(container.querySelector('image[href*="/rarity_star_"]')).toBeNull();
    }
  );
});

describe("card attribute and frame labels", () => {
  it("maps only known attributes to their icon", () => {
    expect(getCardAttrIconPath("cool")).toBe("card_attr/icon_attribute_cool_64.png");
    expect(getCardAttrIconPath(null)).toBeNull();
    expect(getCardAttrIconPath("../x")).toBeNull();
  });

  const labels = createCardFrameLabels((key) => `<${key}>`);

  it("names the rarity and attribute in that order", () => {
    expect(getCardFrameLabel({ rarityType: "rarity_4", attr: "cool" }, labels)).toBe(
      "<cardRarity.rarity_4>, <cool>"
    );
    expect(getCardFrameLabel({ rarityType: "rarity_birthday", attr: null }, labels)).toBe(
      "<cardRarity.rarity_birthday>"
    );
  });

  it("skips unknown values, including inherited object keys", () => {
    expect(getCardFrameLabel({ rarityType: "constructor", attr: "pure" }, labels)).toBe("<pure>");
    expect(getCardFrameLabel({ rarityType: null, attr: "toString" }, labels)).toBe("");
  });
});
