import { cleanup, render, screen, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CardDetail } from "#lib/domain/card-detail.js";
import CardDetailGalleryDialog from "./CardDetailGalleryDialog.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

const card = {
  id: "1501",
  title: "Holding the Heat",
  assetBundleName: "res012_no058",
  rarityType: "rarity_2",
  initialSpecialTrainingStatus: null
} as unknown as CardDetail;

const labels = {
  close: "Close",
  previous: "Previous image",
  next: "Next image",
  download: "Download",
  openInNewWindow: "Open in new window",
  thumbnails: "All images",
  unavailable: "Image unavailable",
  loading: "Loading images...",
  empty: "No images are available."
};

const assetLabels = {
  thumbnail: "Thumbnail",
  small: "Member Small",
  full: "Member (Full)",
  cutout: "Member Cutout",
  cutoutTrimmed: "Member Cutout (Trimmed)",
  gacha: "Member Gacha"
};

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", undefined);
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderGallery = (open: boolean) =>
  render(CardDetailGalleryDialog, {
    card,
    open,
    title: "Card Gallery",
    loadingLabel: "Loading artwork...",
    normalLabel: "Normal",
    trainedLabel: "Trained",
    labels,
    assetLabels
  });

describe("CardDetailGalleryDialog", () => {
  it("asks the server nothing while closed", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderGallery(false);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lists only the art the server has, after a loading state", async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async (input) => new Response(null, { status: String(input).includes("cutout") ? 404 : 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
    renderGallery(true);

    const dialog = screen.getByRole("dialog", { name: card.title });
    expect(within(dialog).getByRole("status").textContent).toContain("Loading artwork...");
    expect(fetchMock).toHaveBeenCalledTimes(6);
    expect(fetchMock.mock.calls.every(([, init]) => init?.method === "HEAD")).toBe(true);

    const strip = await within(dialog).findByRole("list", { name: "All images" });
    expect(
      within(strip)
        .getAllByRole("button")
        .map((thumb) => thumb.getAttribute("aria-label"))
    ).toEqual([
      "Thumbnail (Normal)",
      "Member Small (Normal)",
      "Member (Full) (Normal)",
      "Member Gacha (Normal)"
    ]);
  });

  it("says so when the server has none of the art", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 404 }))
    );
    renderGallery(true);

    const dialog = screen.getByRole("dialog", { name: card.title });
    await vi.waitFor(() =>
      expect(within(dialog).getByRole("status").textContent).toContain(labels.empty)
    );
  });
});
