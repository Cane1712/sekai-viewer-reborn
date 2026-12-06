import { cleanup, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import CardFrameOverlay from "./CardFrameOverlay.svelte";

afterEach(cleanup);

const card = (
  rarityType: string | null,
  initialSpecialTrainingStatus: string | null = null,
  attr: string | null = "cool"
) => ({ rarityType, initialSpecialTrainingStatus, attr });

const frameSrc = (container: HTMLElement): string | null =>
  container.querySelector("img")?.getAttribute("src") ?? null;

const starHrefs = (container: HTMLElement): string[] =>
  Array.from(container.querySelectorAll('image[href*="/card_rarity/"]'), (image) =>
    image.getAttribute("href")!.replace(/^.*\/card_rarity\//, "")
  );

describe("CardFrameOverlay", () => {
  it.each([
    ["rarity_1", "1", 1],
    ["rarity_2", "2", 2],
    ["rarity_3", "3", 3],
    ["rarity_4", "4", 4]
  ])("frames %s with level %s and %i normal stars", (rarityType, level, count) => {
    const { container } = render(CardFrameOverlay, { card: card(rarityType) });

    expect(frameSrc(container)).toMatch(new RegExp(`/card_frame/cardFrame_L_${level}\\.png$`));
    expect(starHrefs(container)).toEqual(Array(count).fill("rarity_star_normal.png"));
  });

  it("uses the birthday frame and one birthday icon", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_birthday") });

    expect(frameSrc(container)).toMatch(/\/card_frame\/cardFrame_L_bd\.png$/);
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

  it("shows the attribute icon in the top corner", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_2", null, "happy") });
    const attr = container.querySelector('image[href$="/card_attr/icon_attribute_happy_64.png"]');

    expect(attr?.getAttribute("x")).toBe("0");
    expect(attr?.getAttribute("y")).toBe("0");
  });

  it("keeps a known attribute when the rarity is unknown", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_9", null, "cute") });

    expect(container.querySelector("img")).toBeNull();
    expect(starHrefs(container)).toEqual([]);
    expect(
      container.querySelector('image[href$="/card_attr/icon_attribute_cute_64.png"]')
    ).not.toBeNull();
  });

  it("ignores an unknown attribute", () => {
    const { container } = render(CardFrameOverlay, { card: card("rarity_1", null, "../x") });

    expect(container.querySelector('image[href*="/card_attr/"]')).toBeNull();
  });

  it("omits frame, stars and attribute when the data is missing", () => {
    const { container } = render(CardFrameOverlay, { card: card(null, null, null) });

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelectorAll("image")).toHaveLength(0);
  });
});
