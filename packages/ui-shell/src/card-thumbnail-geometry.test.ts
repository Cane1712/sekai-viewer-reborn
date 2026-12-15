import { render } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";

// Geometry no real thumbnail uses: the markup can only show it by reading the composer's
// constants, which the composed picture is drawn from too.
vi.mock("@platform/image-composer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/image-composer")>()),
  CARD_THUMBNAIL_ATTR_ICON: { x: 3, y: 5, size: 31 },
  CARD_THUMBNAIL_STAR: { x: 7, step: 23, y: 77, size: 19 }
}));

import { CARD_THUMBNAIL_VIEWBOX_SIZE } from "@platform/image-composer";
import CardThumbnail from "./card-thumbnail.svelte";
import { CARD_ICON_SHADOW_CLASS } from "./card-thumbnail-data";

describe("CardThumbnail layered geometry", () => {
  it("draws its overlay from the composer's geometry constants", async () => {
    const { container } = render(CardThumbnail, {
      src: "https://assets.example.test/jp/res001_no001_normal.webp",
      alt: "Card art",
      attr: "cool",
      rarityType: "rarity_3",
      rarityCount: 3,
      loadMode: "immediate"
    });
    await tick();
    const svg = container.querySelector("svg");
    // The composer scales this view box to its picture.
    expect(svg?.getAttribute("viewBox")).toBe(
      `0 0 ${CARD_THUMBNAIL_VIEWBOX_SIZE} ${CARD_THUMBNAIL_VIEWBOX_SIZE}`
    );
    const box = (image: Element) =>
      ["x", "y", "width", "height"].map((name) => image.getAttribute(name));
    const [attr, ...stars] = Array.from(container.querySelectorAll("svg image"));
    expect(box(attr!)).toEqual(["3", "5", "31", "31"]);
    expect(stars.map(box)).toEqual([
      ["7", "77", "19", "19"],
      ["30", "77", "19", "19"],
      ["53", "77", "19", "19"]
    ]);
    for (const image of [attr!, ...stars]) {
      expect(image.getAttribute("class")).toBe(CARD_ICON_SHADOW_CLASS);
    }
  });
});
