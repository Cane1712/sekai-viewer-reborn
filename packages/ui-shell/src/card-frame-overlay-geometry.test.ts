import { render } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";

// Geometry no real card uses: the markup can only show it by reading the composer's constants,
// which the composed landscape picture is drawn from too.
vi.mock("@platform/image-composer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/image-composer")>()),
  CARD_LANDSCAPE_WIDTH: 900,
  CARD_LANDSCAPE_HEIGHT: 500,
  CARD_LANDSCAPE_ATTR_ICON: { x: 700, y: 3, width: 80, height: 90 },
  CARD_LANDSCAPE_STAR: { x: 20, size: 50, columnBottom: 10, offsets: [5, 60, 115, 170] },
  CARD_LANDSCAPE_MASTER_RANK: { x: 790, y: 390, size: 100 },
  getCardLandscapeStarY: (index: number) => 400 - index * 55
}));

import CardFrameOverlay from "./card-frame-overlay.svelte";

describe("CardFrameOverlay geometry", () => {
  it("draws its overlay from the composer's geometry constants", () => {
    const { container } = render(CardFrameOverlay, {
      card: { rarityType: "rarity_3", initialSpecialTrainingStatus: null, attr: "cool" },
      split: true,
      masterRank: 2
    });
    const box = (image: Element) =>
      ["x", "y", "width", "height"].map((name) => image.getAttribute(name));

    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 900 500");
    const [attr] = container.querySelectorAll('image[href*="icon_attribute"]');
    expect(box(attr!)).toEqual(["700", "3", "80", "90"]);
    const column = (side: string) =>
      Array.from(container.querySelectorAll(`.card-grid-rarity-stack-${side} image`), box);
    expect(column("left")).toEqual([
      ["20", "400", "50", "50"],
      ["20", "345", "50", "50"],
      ["20", "290", "50", "50"]
    ]);
    // The trained column mirrors the left one: 900 - 20 - 50.
    expect(column("right").map(([x]) => x)).toEqual(["830", "830", "830"]);
    const [rank] = container.querySelectorAll('image[href*="masterRank_L_"]');
    expect(box(rank!)).toEqual(["790", "390", "100", "100"]);
  });
});
