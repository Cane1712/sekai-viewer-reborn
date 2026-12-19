import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPOSED_RETRY_DELAY_MS } from "#classic/composed-picture.svelte.js";
import { failComposedPicture } from "#classic/test/composed-picture.js";

const publicEnv = vi.hoisted(() => ({ PUBLIC_COMPOSED_CARD_THUMBNAILS: "true" }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  get PUBLIC_COMPOSED_CARD_THUMBNAILS() {
    return publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS;
  }
}));

import CardThumb from "./CardThumb.svelte";

const card = { assetBundleName: "res001_no001", rarityType: "rarity_4", attr: "cool" };
const PICTURE = "/classic/img/card/thumbnail/jp/res001_no001";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
});

type Props = Partial<Parameters<typeof CardThumb>[1]>;
const renderThumb = (props: Props = {}) =>
  render(CardThumb, { card, alt: "Card", class: "extra", ...props });
const thumbContainer = (props: Props = {}) => renderThumb(props).container;

describe("CardThumb", () => {
  it("draws the layers while composed pictures are off", () => {
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "false";
    const container = thumbContainer({ level: 60 });
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg[aria-label='Card']")).not.toBeNull();
  });

  it("draws one composed picture with the level bar and master rank", () => {
    const image = thumbContainer({ level: 60, masterRank: 5 }).querySelector("img");
    expect(image?.getAttribute("src")).toBe(
      `${PICTURE}_after_training.webp?r=4&a=cool&m=5&lv=60&v=3`
    );
    expect(image?.getAttribute("alt")).toBe("Card");
    expect(image?.getAttribute("loading")).toBe("lazy");
    expect(image?.classList.contains("extra")).toBe(true);
  });

  it("names neither a bar nor a diamond for no level and master rank 0", () => {
    const image = thumbContainer({ masterRank: 0 }).querySelector("img");
    expect(image?.getAttribute("src")).toBe(`${PICTURE}_normal.webp?r=4&a=cool&v=3`);
  });

  it.each([
    ["a power band", { power: 300000 }],
    ["a level the picture cannot draw", { level: 61 }],
    ["a master rank the picture cannot draw", { masterRank: 6 }],
    ["a card the picture cannot name", { card: { ...card, attr: null } }]
  ])("draws the layers for %s", (_label, props) => {
    const container = thumbContainer(props);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("hides a failed picture, requests it once more at the same URL, then draws the layers", async () => {
    const container = thumbContainer();
    const first = container.querySelector("img")!;
    const src = first.getAttribute("src");
    await fireEvent.error(first);
    expect(first.style.visibility).toBe("hidden");
    await vi.advanceTimersByTimeAsync(COMPOSED_RETRY_DELAY_MS);
    const second = container.querySelector("img")!;
    expect(second).not.toBe(first);
    expect(second.getAttribute("src")).toBe(src);
    expect(second.style.visibility).toBe("");
    await fireEvent.error(second);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg[aria-label='Card']")).not.toBeNull();
  });

  it("starts afresh for another card after a final failure", async () => {
    const { container, rerender } = renderThumb();
    await failComposedPicture(container);
    await rerender({ card: { ...card, assetBundleName: "res001_no002" } });
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "/classic/img/card/thumbnail/jp/res001_no002_normal.webp?r=4&a=cool&v=3"
    );
  });

  it("drops a pending retry and ignores a late error of the previous picture", async () => {
    const { container, rerender } = renderThumb();
    const image = container.querySelector("img")!;
    const oldSrc = image.getAttribute("src")!;
    await fireEvent.error(image);
    await rerender({ card: { ...card, assetBundleName: "res001_no002" } });
    const newSrc = image.getAttribute("src");
    expect(newSrc).not.toBe(oldSrc);
    // The element of the previous picture reports its error late.
    image.setAttribute("src", oldSrc);
    await fireEvent.error(image);
    image.setAttribute("src", newSrc!);
    await vi.runAllTimersAsync();
    expect(container.querySelector("img")).toBe(image);
  });

  it("drops the retry of a previous card and retries the new one", async () => {
    const { container, rerender } = renderThumb();
    await fireEvent.error(container.querySelector("img")!);
    await rerender({ card: { ...card, assetBundleName: "res001_no002" } });
    const next = container.querySelector("img")!;
    expect(next.style.visibility).toBe("");
    await fireEvent.error(next);
    await vi.advanceTimersByTimeAsync(COMPOSED_RETRY_DELAY_MS);
    const retried = container.querySelector("img")!;
    expect(retried).not.toBe(next);
    expect(retried.getAttribute("src")).toBe(
      "/classic/img/card/thumbnail/jp/res001_no002_normal.webp?r=4&a=cool&v=3"
    );
  });

  it("leaves no pending retry once unmounted", async () => {
    const { container, unmount } = renderThumb();
    await fireEvent.error(container.querySelector("img")!);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
