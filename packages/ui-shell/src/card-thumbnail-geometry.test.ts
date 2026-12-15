import { render } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";

// Geometry no real thumbnail uses: the markup can only show it by reading the composer's
// constants, which the composed picture is drawn from too.
vi.mock("@platform/image-composer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/image-composer")>()),
  CARD_THUMBNAIL_SIZE: 200,
  CARD_THUMBNAIL_ATTR_ICON: { x: 3, y: 5, width: 31, height: 33 },
  CARD_THUMBNAIL_STAR: { x: 7, step: 23, size: 19 },
  CARD_THUMBNAIL_ROW_BOTTOM: { withLevel: 150, withoutLevel: 180 },
  CARD_THUMBNAIL_FRAME_BOTTOM_BAND: 10,
  CARD_THUMBNAIL_LEVEL_BAR: {
    y: 160,
    height: 40,
    color: { r: 1, g: 2, b: 3, alpha: 0.5 },
    textX: 9,
    textSize: 21
  },
  CARD_THUMBNAIL_MASTER_RANK: { size: 60 }
}));

import { getLevelTextLayers } from "@platform/image-composer";
import CardThumbnail from "./card-thumbnail.svelte";

const props = {
  src: "https://assets.example.test/jp/res001_no001_normal.webp",
  alt: "Card art",
  attr: "cool",
  rarityType: "rarity_3",
  rarityCount: 3,
  loadMode: "immediate" as const
};

const box = (element: Element) =>
  ["x", "y", "width", "height"].map((name) => element.getAttribute(name));

describe("CardThumbnail layered geometry", () => {
  it("draws its overlay from the composer's geometry constants", async () => {
    const { container } = render(CardThumbnail, props);
    await tick();
    const svgs = container.querySelectorAll("svg");
    expect(svgs).toHaveLength(1);
    // The view box is the composed picture's canvas, in pixels.
    expect(svgs[0]?.getAttribute("viewBox")).toBe("0 0 200 200");
    const [attr, ...stars] = Array.from(container.querySelectorAll("svg image"));
    expect(box(attr!)).toEqual(["3", "5", "31", "33"]);
    expect(stars.map(box)).toEqual([
      ["7", "161", "19", "19"],
      ["30", "161", "19", "19"],
      ["53", "161", "19", "19"]
    ]);
    for (const image of [attr!, ...stars]) {
      expect(image.hasAttribute("class")).toBe(false);
    }
  });

  it("draws the bar under the frame, moves the stars above it, and draws the master rank", async () => {
    const { container } = render(CardThumbnail, { ...props, level: 42, masterRank: 2 });
    await tick();
    const [bar, overlay] = Array.from(container.querySelectorAll("svg"));
    const frame = container.querySelector("img[aria-hidden='true']");
    // The bar's picture comes before the frame and has no z-index, so the frame covers it.
    expect(bar!.compareDocumentPosition(frame!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bar!.getAttribute("class")).not.toContain("z-");
    expect(box(bar!.querySelector("rect")!)).toEqual(["0", "160", "200", "40"]);
    expect(bar!.querySelector("rect")!.getAttribute("fill")).toBe("rgb(1 2 3 / 0.5)");
    // The composed picture's glyph sprites of "Lv.42", between the bar's top and the frame's
    // bottom band.
    const glyphs = Array.from(bar!.querySelectorAll("image"));
    expect(glyphs.map(box)).toEqual(
      getLevelTextLayers(42, 9, 160, 30, 21).map((layer) =>
        [layer.x, layer.y, layer.width, layer.height].map(String)
      )
    );
    expect(glyphs.map((image) => image.getAttribute("href")?.split("/").at(-1))).toEqual([
      "glyph_L.png",
      "glyph_v.png",
      "glyph_dot.png",
      "glyph_4.png",
      "glyph_2.png"
    ]);
    expect(glyphs[0]?.getAttribute("preserveAspectRatio")).toBe("none");
    const images = Array.from(overlay!.querySelectorAll("image"));
    expect(images.slice(1, 4).map((image) => image.getAttribute("y"))).toEqual([
      "131",
      "131",
      "131"
    ]);
    expect(box(images.at(-1)!)).toEqual(["140", "140", "60", "60"]);
    expect(images.at(-1)!.getAttribute("href")).toMatch(/masterRank_S_2\.png$/);
  });

  it("draws no bar or master rank without the icons", async () => {
    const { container } = render(CardThumbnail, {
      ...props,
      level: 42,
      masterRank: 2,
      showIcons: false
    });
    await tick();
    expect(container.querySelectorAll("svg")).toHaveLength(0);
  });
});
