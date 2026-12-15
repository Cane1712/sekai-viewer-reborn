import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CardDetail } from "#lib/domain/card-detail.js";
import CardDetailHero from "./CardDetailHero.svelte";
import { createCardFrameLabels } from "./card-presentation";

vi.mock("$app/env/public", () => ({
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  PUBLIC_COMPOSED_CARD_THUMBNAILS: ""
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const baseCard = {
  id: "1501",
  title: "Holding the Heat",
  assetBundleName: "res012_no058",
  attr: "cool",
  rarityType: "rarity_4",
  maxLevel: 50,
  trainingMaxLevel: 60,
  maxSkillLevel: 4,
  character: { id: 12, firstName: "Aoyagi", givenName: "Toya", unit: "street" },
  supportUnit: "none",
  cardSupplyType: "term_limited",
  cardSupplyAssetBundleName: null,
  initialSpecialTrainingStatus: null,
  releaseAt: Date.UTC(2026, 10, 30, 2),
  archivePublishedAt: null,
  seq: null,
  flavorText: null,
  gachaPhrase: null,
  skill: null
} satisfies CardDetail;

const labels = {
  type: "Type",
  release: "Release",
  frame: createCardFrameLabels(
    (key) =>
      ({
        "cardRarity.rarity_4": "4 stars",
        "cardRarity.rarity_birthday": "Birthday",
        cool: "Cool"
      })[key] ?? key
  ),
  normal: "Normal",
  trained: "Trained",
  imageUnavailable: "Image unavailable",
  cardImageAltSuffix: "card image",
  enlarge: "Enlarge card art",
  artVersion: "Card art version",
  close: "Close",
  galleryButton: "Card Gallery",
  galleryTitle: "Card Gallery",
  galleryLoading: "Loading artwork...",
  gallery: {
    close: "Close",
    previous: "Previous image",
    next: "Next image",
    download: "Download",
    openInNewWindow: "Open in new window",
    thumbnails: "All images",
    unavailable: "Image unavailable",
    loading: "Loading images...",
    empty: "No images are available."
  },
  galleryAssets: {
    thumbnail: "Thumbnail",
    small: "Member Small",
    full: "Member (Full)",
    cutout: "Member Cutout",
    cutoutTrimmed: "Member Cutout (Trimmed)",
    gacha: "Member Gacha"
  }
};

const renderHero = (
  card: CardDetail = baseCard,
  unitProfiles: Promise<Record<string, string>> | Record<string, string> = {
    street: "Vivid BAD SQUAD"
  }
) => {
  vi.stubGlobal("IntersectionObserver", undefined);
  return render(CardDetailHero, { card, region: "jp", uiLocale: "en", unitProfiles, labels });
};

const backdropImage = (): HTMLImageElement =>
  screen.getByTestId("detail-hero-backdrop").querySelector("img")!;

describe("CardDetailHero", () => {
  it("names the card in the page heading beside the art", () => {
    renderHero();

    const heading = screen.getByRole("heading", { level: 1, name: "Holding the Heat" });
    expect(heading).toBeTruthy();
    expect(screen.getByTestId("card-detail-hero").getAttribute("aria-labelledby")).toBe(heading.id);
    expect(screen.getByText("#1501")).toBeTruthy();
  });

  it("links the character and the unit by name", () => {
    renderHero();

    expect(screen.getByRole("link", { name: "Aoyagi Toya" }).getAttribute("href")).toBe(
      "/character/jp/12"
    );
    const unitLink = screen.getByRole("link", { name: "Vivid BAD SQUAD" });
    expect(unitLink.getAttribute("href")).toBe("/unit/jp/street");
  });

  it("shows the formatted unit code until the unit names arrive", async () => {
    let resolveProfiles!: (profiles: Record<string, string>) => void;
    renderHero(
      baseCard,
      new Promise((resolve) => {
        resolveProfiles = resolve;
      })
    );

    const unit = screen.getByTestId("card-detail-unit");
    expect(unit.textContent?.trim()).not.toBe("Vivid BAD SQUAD");
    resolveProfiles({ street: "Vivid BAD SQUAD" });
    await vi.waitFor(() => expect(unit.textContent?.trim()).toBe("Vivid BAD SQUAD"));
  });

  it("labels the supply type, rarity, and release date for assistive technology", () => {
    renderHero();

    expect(screen.getByTestId("card-detail-supply-type").textContent).toBe("Type: Term Limited");
    const rarity = screen.getByTestId("card-detail-rarity");
    expect(rarity.querySelectorAll('img[src$="/rarity_star_normal.png"]')).toHaveLength(4);
    expect(rarity.textContent?.trim()).toBe("4 stars");
    expect(screen.getByTestId("card-detail-release").textContent).toMatch(/^Release: .*2026/);
    expect(screen.getByText("Cool")).toBeTruthy();
  });

  it("shows one birthday icon and omits missing facts", async () => {
    renderHero({
      ...baseCard,
      rarityType: "rarity_birthday",
      attr: null,
      cardSupplyType: null,
      character: null,
      releaseAt: null
    });
    await tick();

    const rarity = screen.getByTestId("card-detail-rarity");
    expect(rarity.querySelectorAll('img[src$="/rarity_birthday.png"]')).toHaveLength(1);
    expect(screen.queryByTestId("card-detail-supply-type")).toBeNull();
    expect(screen.queryByTestId("card-detail-release")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText("Cool")).toBeNull();
  });

  it("draws the unframed full art behind the text beside a framed thumbnail", async () => {
    renderHero();

    expect(backdropImage().getAttribute("src")).toContain("/res012_no058/card_normal.webp");
    const thumbnail = screen.getByTestId("card-detail-thumbnail");
    expect(thumbnail.querySelector("img")?.getAttribute("src")).toContain(
      "/thumbnail/chara/res012_no058_normal.webp"
    );
    await fireEvent.load(thumbnail.querySelector("img")!);
    expect(thumbnail.querySelector('img[src*="cardFrame_S_4"]')).not.toBeNull();
    expect(thumbnail.querySelectorAll('image[href$="/rarity_star_normal.png"]')).toHaveLength(4);
  });

  it("switches the art and the thumbnail to the trained version", async () => {
    renderHero();

    await fireEvent.click(screen.getByRole("tab", { name: "Trained" }));
    expect(backdropImage().getAttribute("src")).toContain("/card_after_training.webp");
    const thumbnail = screen.getByTestId("card-detail-thumbnail");
    expect(thumbnail.getAttribute("role")).toBe("tabpanel");
    expect(thumbnail.querySelector("img")?.getAttribute("src")).toContain("_after_training.webp");
  });

  it("hides the switch when the card has no trained art", () => {
    renderHero({ ...baseCard, rarityType: "rarity_2" });

    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByTestId("card-detail-thumbnail").hasAttribute("role")).toBe(false);
  });

  it("opens the full art in the image preview from the art itself", async () => {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    renderHero();

    const art = screen.getByRole("button", { name: "Enlarge card art" });
    expect(art.getAttribute("data-testid")).toBe("detail-hero-backdrop");
    await fireEvent.click(art);
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Download PNG" }).getAttribute("href")).toContain(
      "/card_normal.png"
    );
  });

  it("keeps the framed thumbnail when the full art cannot load", async () => {
    vi.useFakeTimers();
    renderHero();

    for (const delay of [0, 400, 1100]) {
      await vi.advanceTimersByTimeAsync(delay);
      await fireEvent.error(backdropImage());
    }
    await tick();

    expect(screen.queryByTestId("detail-hero-backdrop")).toBeNull();
    expect(screen.getByTestId("card-detail-thumbnail").querySelector("img")).not.toBeNull();
    // The gallery button moves below the text.
    expect(screen.getByRole("button", { name: "Card Gallery" })).toBeTruthy();
  });

  it("shows the art and the framed thumbnail that are already complete on mount", () => {
    const complete = vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    const width = vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(512);
    try {
      renderHero();

      expect(backdropImage().classList).toContain("opacity-100");
      const thumbnail = screen.getByTestId("card-detail-thumbnail");
      expect(thumbnail.querySelector(".skeleton")).toBeNull();
      expect(thumbnail.querySelector('img[src$="/cardFrame_S_4.png"]')).not.toBeNull();
    } finally {
      complete.mockRestore();
      width.mockRestore();
    }
  });

  it("names the switch and lets the thumbnail panel take focus", () => {
    renderHero();

    expect(screen.getByRole("tablist", { name: "Card art version" })).toBeTruthy();
    const panel = screen.getByRole("tabpanel");
    expect(panel.getAttribute("tabindex")).toBe("0");
    expect(panel.querySelector("img")?.getAttribute("alt")).toBe("");
  });
});
