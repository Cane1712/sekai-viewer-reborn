// @vitest-environment jsdom

import { cleanup, render, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RegionSelection } from "#lib/region-selection.svelte.js";
import CardStoryPicker from "./CardStoryPicker.svelte";
import type { StoryPickerLabels } from "./story-picker-view";

const formatterKeys = new Set([
  "regionName",
  "episodeNumber",
  "storyCount",
  "eventCount",
  "cardCount",
  "episodeCount",
  "characterCount"
]);

// Every string label reads as its key; the formatting labels prefix their value.
const labels = new Proxy({} as StoryPickerLabels, {
  get: (_target, key: string) =>
    formatterKeys.has(key) ? (value: unknown) => `${key}:${String(value)}` : key
});

const payload = {
  cards: [
    {
      cardId: 701,
      cardName: "Virtual Singer card",
      characterId: 21,
      characterName: "Hatsune Miku",
      unit: "piapro",
      supportUnit: "light_sound",
      normalArt: { src: "https://assets.test/normal.webp", fallbackSrc: null },
      trainedArt: { src: "https://assets.test/trained.webp", fallbackSrc: null },
      attr: "cool",
      rarityType: "rarity_4",
      episodes: [
        { storyId: "2001", label: "Episode one" },
        { storyId: "2002", label: "Episode two" }
      ]
    }
  ],
  unitOptions: [
    { value: "piapro", label: "VIRTUAL SINGER" },
    { value: "light_sound", label: "Leo/need" }
  ],
  characterOptions: [],
  pagination: { page: 1, hasNext: false, total: 1 }
};

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(payload)))
  );
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderPicker = async () => {
  const result = render(CardStoryPicker, {
    props: {
      labels,
      storyHref: (storyId: string) => `/story-reader/jp/card/${storyId}`,
      requestStory: vi.fn()
    },
    context: new Map([["media-lab-site:region-selection", new RegionSelection()]])
  });
  const link = await waitFor(() => result.getByRole("link", { name: /Virtual Singer card/ }), {
    timeout: 2000
  });
  return { ...result, link };
};

const episodeDialog = (container: HTMLElement): HTMLDialogElement =>
  container.ownerDocument.querySelector(
    'dialog[aria-labelledby="card-episode-dialog-title"]'
  ) as HTMLDialogElement;

describe("CardStoryPicker tiles", () => {
  it("links each tile to the card's first episode and opens a dialog", async () => {
    const { link } = await renderPicker();

    expect(link.getAttribute("href")).toBe("/story-reader/jp/card/2001");
    expect(link.getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("names the rarity, attribute, unit, support unit, and ID that the tile shows as icons", async () => {
    const { link } = await renderPicker();

    expect(link.getAttribute("aria-label")).toBe(
      "Virtual Singer card #701, 4*, Cool, VIRTUAL SINGER, filterSupportUnit: Leo/need"
    );
  });

  it("opens the episode dialog on a plain click instead of following the link", async () => {
    const { link, container, getByText } = await renderPicker();

    const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(episodeDialog(container).hasAttribute("open")).toBe(true);
    await waitFor(() => expect(getByText("Episode two")).toBeTruthy());
  });

  it("leaves modified clicks to the browser", async () => {
    const { link, container } = await renderPicker();

    const event = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      button: 0,
      ctrlKey: true
    });
    link.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(episodeDialog(container).hasAttribute("open")).toBe(false);
  });

  it("uses the shared card list tile", async () => {
    const { link } = await renderPicker();

    expect(link.querySelector("article.card-hover-lift")).not.toBeNull();
    expect(link.querySelector("h2")?.textContent).toBe("Virtual Singer card");
  });
});
