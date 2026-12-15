import { cleanup, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import CardFrameOverlay from "./card-frame-overlay.svelte";

afterEach(cleanup);

const card = (
  rarityType: string | null,
  initialSpecialTrainingStatus: string | null = null,
  attr: string | null = "cool"
) => ({ rarityType, initialSpecialTrainingStatus, attr });

const frameSrc = (container: HTMLElement): string | null =>
  container.querySelector("img")?.getAttribute("src") ?? null;

const starHrefs = (container: HTMLElement): string[] =>
  Array.from(container.querySelectorAll('image[href*="/rarity_"]'), (image) =>
    image.getAttribute("href")!.replace(/^.*\//, "")
  );

describe("CardFrameOverlay", () => {
  it.each([
    ["rarity_1", "1", 1],
    ["rarity_2", "2", 2],
    ["rarity_3", "3", 3],
    ["rarity_4", "4", 4]
  ])("frames %s with level %s and %i normal stars", (rarityType, level, count) => {
    const { container } = render(CardFrameOverlay, { card: card(rarityType) });

    expect(frameSrc(container)).toMatch(new RegExp(`/cardFrame_L_${level}\\.png$`));
    expect(starHrefs(container)).toEqual(Array(count).fill("rarity_star_normal.png"));
  });

  it("uses the birthday frame and one birthday icon", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_birthday") });

    expect(frameSrc(container)).toMatch(/\/cardFrame_L_bd\.png$/);
    expect(starHrefs(container)).toEqual(["rarity_birthday.png"]);
  });

  it("shows trained stars for trained-only cards", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_4", "done") });

    expect(starHrefs(container)).toEqual(Array(4).fill("rarity_star_afterTraining.png"));
  });

  it("shows trained stars for trained art", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_3"), trained: true });

    expect(starHrefs(container)).toEqual(Array(3).fill("rarity_star_afterTraining.png"));
  });

  it("keeps the normal column normal when split, even for trained art", () => {
    const { container } = render(CardFrameOverlay, {
      card: card("rarity_3"),
      trained: true,
      split: true
    });

    expect(starHrefs(container).slice(0, 3)).toEqual(Array(3).fill("rarity_star_normal.png"));
  });

  it("adds a trained star column when split", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_3"), split: true });

    expect(starHrefs(container)).toEqual([
      ...Array(3).fill("rarity_star_normal.png"),
      ...Array(3).fill("rarity_star_afterTraining.png")
    ]);
    expect(container.querySelector(".card-grid-rarity-stack-left")).not.toBeNull();
    expect(container.querySelector(".card-grid-rarity-stack-right")).not.toBeNull();
  });

  it("draws the in-game 940×530 card: attribute top right, stars bottom left", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_2", null, "happy") });
    const box = (image: Element | null) =>
      ["x", "y", "width", "height"].map((name) => image?.getAttribute(name));

    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 940 530");
    expect(box(container.querySelector('image[href$="/icon_attribute_happy_88.png"]'))).toEqual([
      "812",
      "0",
      "88",
      "92"
    ]);
    const stars = Array.from(container.querySelectorAll('image[href*="/rarity_"]'), box);
    expect(stars).toHaveLength(2);
    stars.forEach(([x, y, width, height], index) => {
      expect([x, width, height]).toEqual(["24.2", "55.76", "55.76"]);
      expect(Number(y)).toBeCloseTo([446.48, 398.42][index]!, 6);
    });
  });

  it("mirrors the split trained column at the right edge", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_3"), split: true });
    const right = container.querySelectorAll(".card-grid-rarity-stack-right image");

    expect(right).toHaveLength(3);
    expect(Number(right[0]?.getAttribute("x"))).toBeCloseTo(940 - 24.2 - 55.76, 6);
  });

  it("draws the master rank at the bottom right only when one is given", () => {
    const rankImage = (container: HTMLElement) =>
      container.querySelector('image[href*="/masterRank_L_"]');

    expect(rankImage(render(CardFrameOverlay, { card: card("rarity_4") }).container)).toBeNull();
    cleanup();
    for (const masterRank of [1, 5]) {
      const { container } = render(CardFrameOverlay, { card: card("rarity_4"), masterRank });
      const rank = rankImage(container);
      expect(rank?.getAttribute("href")).toMatch(new RegExp(`/masterRank_L_${masterRank}\\.png$`));
      expect(["x", "y", "width", "height"].map((name) => rank?.getAttribute(name))).toEqual([
        "812",
        "402",
        "104",
        "104"
      ]);
      cleanup();
    }
    for (const masterRank of [0, -1, 6, 2.5]) {
      const { container } = render(CardFrameOverlay, { card: card("rarity_4"), masterRank });
      expect(rankImage(container)).toBeNull();
      cleanup();
    }
  });

  it("keeps a known attribute when the rarity is unknown", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_9", null, "cute") });

    expect(container.querySelector("img")).toBeNull();
    expect(starHrefs(container)).toEqual([]);
    expect(container.querySelector('image[href$="/icon_attribute_cute_88.png"]')).not.toBeNull();
  });

  it("ignores an unknown attribute", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_1", null, "../x") });

    expect(container.querySelector('image[href*="icon_attribute"]')).toBeNull();
  });

  it("omits frame, stars and attribute when the data is missing", () => {
    const { container } = render(CardFrameOverlay, { card: card(null, null, null) });

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelectorAll("image")).toHaveLength(0);
  });
});
