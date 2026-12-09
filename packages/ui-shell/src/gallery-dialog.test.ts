import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GalleryDialog from "./gallery-dialog.svelte";
import type { GalleryDialogItem, GalleryDialogProps } from "./gallery-dialog.types";

const labels = {
  close: "Close",
  previous: "Previous image",
  next: "Next image",
  download: "Download",
  openInNewWindow: "Open in new window",
  thumbnails: "Images",
  unavailable: "Image unavailable",
  loading: "Loading images",
  empty: "No images"
};

const items: GalleryDialogItem[] = [
  { key: "banner", label: "Banner", src: "https://cdn.example.test/banner.webp", alt: "Banner" },
  {
    key: "logo",
    label: "Logo",
    detail: "Trained",
    src: "https://cdn.example.test/logo.webp",
    alt: "Logo"
  },
  {
    key: "background",
    label: "Background",
    src: "https://cdn.example.test/bg_1.webp",
    fallbackSrc: "https://cdn.example.test/bg.webp",
    alt: "Background"
  }
];

const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", undefined);
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    })
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    })
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  for (const [name, descriptor] of [
    ["showModal", originalShowModal],
    ["close", originalClose]
  ] as const) {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, name, descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
  }
});

const renderGallery = (props: Partial<GalleryDialogProps> = {}) =>
  render(GalleryDialog, {
    open: true,
    title: "Spark the Pulse",
    eyebrow: "Gallery",
    items,
    labels,
    formatOptions: ["webp", "png"],
    ...props
  });

const stageImage = (): HTMLImageElement =>
  screen.getByTestId("gallery-dialog-stage").querySelector("img")!;

describe("GalleryDialog", () => {
  it("opens as a labelled modal on the first image and renders nothing while closed", async () => {
    const closed = renderGallery({ open: false });
    expect(closed.container.querySelector("dialog")?.hasAttribute("open")).toBe(false);
    expect(closed.container.querySelector("img")).toBeNull();
    cleanup();

    const { container } = renderGallery();
    const dialog = container.querySelector("dialog")!;
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.classList).toContain("modal");
    const heading = screen.getByRole("heading", { level: 2, name: "Spark the Pulse" });
    expect(dialog.getAttribute("aria-labelledby")).toBe(heading.id);
    expect(stageImage().getAttribute("src")).toBe(items[0]!.src);
    expect(stageImage().getAttribute("alt")).toBe("Banner");
    expect(dialog.textContent).toContain("1 / 3");
    // Escape and the backdrop both close through the native dialog form.
    expect(dialog.querySelector("form.modal-backdrop")).not.toBeNull();
  });

  it("moves with the previous and next buttons and wraps around", async () => {
    const { container } = renderGallery();

    await fireEvent.click(screen.getByRole("button", { name: "Next image" }));
    expect(stageImage().getAttribute("src")).toBe(items[1]!.src);
    expect(container.textContent).toContain("Trained");
    expect(container.textContent).toContain("2 / 3");

    await fireEvent.click(screen.getByRole("button", { name: "Previous image" }));
    await fireEvent.click(screen.getByRole("button", { name: "Previous image" }));
    expect(stageImage().getAttribute("src")).toBe(items[2]!.src);
  });

  it("moves with the arrow keys", async () => {
    const { container } = renderGallery();
    const dialog = container.querySelector("dialog")!;

    await fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(stageImage().getAttribute("src")).toBe(items[1]!.src);
    await fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    await fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(stageImage().getAttribute("src")).toBe(items[2]!.src);
  });

  it("jumps from the thumbnail strip and marks the current image", async () => {
    renderGallery();
    const strip = screen.getByRole("list", { name: "Images" });
    const thumbs = within(strip).getAllByRole("button");
    expect(thumbs.map((thumb) => thumb.getAttribute("aria-label"))).toEqual([
      "Banner",
      "Logo (Trained)",
      "Background"
    ]);
    expect(thumbs[0]!.getAttribute("aria-current")).toBe("true");

    await fireEvent.click(thumbs[2]!);
    expect(stageImage().getAttribute("src")).toBe(items[2]!.src);
    expect(thumbs[2]!.getAttribute("aria-current")).toBe("true");
    expect(thumbs[0]!.hasAttribute("aria-current")).toBe(false);
  });

  it("offers a download per format and opens the current image in a new window", async () => {
    renderGallery();

    const webp = screen.getByRole("link", { name: "Download WEBP" });
    const png = screen.getByRole("link", { name: "Download PNG" });
    expect(webp.getAttribute("href")).toBe("https://cdn.example.test/banner.webp");
    expect(png.getAttribute("href")).toBe("https://cdn.example.test/banner.png");
    expect(png.hasAttribute("download")).toBe(true);
    const external = screen.getByRole("link", { name: "Open in new window" });
    expect(external.getAttribute("target")).toBe("_blank");

    await fireEvent.click(screen.getByRole("button", { name: "Next image" }));
    expect(screen.getByRole("link", { name: "Download PNG" }).getAttribute("href")).toBe(
      "https://cdn.example.test/logo.png"
    );
  });

  it("offers a plain download without formats", () => {
    renderGallery({ formatOptions: [] });

    expect(screen.getByRole("link", { name: "Download" }).getAttribute("href")).toBe(items[0]!.src);
  });

  it("shows the placeholder until the image loads", async () => {
    renderGallery();
    const stage = screen.getByTestId("gallery-dialog-stage");
    expect(stage.querySelector(".skeleton")).not.toBeNull();
    expect(stageImage().classList).toContain("opacity-0");

    await fireEvent.load(stageImage());
    expect(stage.querySelector(".skeleton")).toBeNull();
    expect(stageImage().classList).toContain("opacity-100");
  });

  it("shows the failure state for an image that cannot load, with its links disabled", async () => {
    vi.useFakeTimers();
    renderGallery({ items: [items[0]!, items[1]!] });

    // The first try and both delayed retries fail; there is no fallback source.
    for (const delay of [0, 400, 1100]) {
      await vi.advanceTimersByTimeAsync(delay);
      await fireEvent.error(stageImage());
    }
    await tick();

    expect(screen.getByTestId("gallery-dialog-failed").textContent).toContain("Image unavailable");
    // The controls stay in place (focus is not lost) but lead nowhere.
    const openLink = screen.getByRole("link", { name: "Open in new window" });
    expect(openLink.getAttribute("aria-disabled")).toBe("true");
    expect(openLink.hasAttribute("href")).toBe(false);
    const downloadToggle = screen.getByLabelText("Download");
    expect(downloadToggle.getAttribute("aria-disabled")).toBe("true");
    await fireEvent.click(downloadToggle);
    expect(downloadToggle.closest("details")?.open).toBe(false);
    // The other images stay reachable.
    await fireEvent.click(screen.getByRole("button", { name: "Next image" }));
    expect(screen.queryByTestId("gallery-dialog-failed")).toBeNull();
    expect(stageImage().getAttribute("src")).toBe(items[1]!.src);
  });

  it("shows the loading and empty states", async () => {
    const { rerender } = renderGallery({ items: [], loading: true });
    expect(screen.getByTestId("gallery-dialog-state").textContent).toContain("Loading images");

    await rerender({ items: [], loading: false });
    expect(screen.getByTestId("gallery-dialog-state").textContent).toContain("No images");
    expect(screen.queryByRole("button", { name: "Next image" })).toBeNull();
  });

  it("has no navigation for a single image", () => {
    renderGallery({ items: [items[0]!] });

    expect(screen.queryByRole("button", { name: "Next image" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Images" })).toBeNull();
  });

  it("reports closing and starts again on the first image when reopened", async () => {
    const { container, rerender } = renderGallery();
    const dialog = container.querySelector("dialog")!;
    await fireEvent.click(screen.getByRole("button", { name: "Next image" }));

    dialog.close();
    await tick();
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(container.querySelector("img")).toBeNull();

    await rerender({ open: true });
    expect(stageImage().getAttribute("src")).toBe(items[0]!.src);
  });

  it("treats an image that is already complete on mount as loaded", () => {
    const complete = vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    const width = vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(640);
    try {
      renderGallery();

      expect(screen.getByTestId("gallery-dialog-stage").querySelector(".skeleton")).toBeNull();
      expect(stageImage().classList).toContain("opacity-100");
    } finally {
      complete.mockRestore();
      width.mockRestore();
    }
  });

  it("reverses the arrow keys in right-to-left layouts", async () => {
    const { container } = renderGallery();
    const dialog = container.querySelector("dialog")!;
    dialog.style.direction = "rtl";

    await fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(stageImage().getAttribute("src")).toBe(items[1]!.src);
    await fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(stageImage().getAttribute("src")).toBe(items[0]!.src);
  });

  it("ignores arrow keys with modifiers, already handled, or inside the download menu", async () => {
    const { container } = renderGallery();
    const dialog = container.querySelector("dialog")!;

    await fireEvent.keyDown(dialog, { key: "ArrowRight", altKey: true });
    await fireEvent.keyDown(dialog, { key: "ArrowRight", shiftKey: true });
    await fireEvent.keyDown(dialog, { key: "ArrowRight", ctrlKey: true });
    await fireEvent.keyDown(dialog, { key: "ArrowRight", metaKey: true });
    const handled = new KeyboardEvent("keydown", { key: "ArrowRight", cancelable: true });
    handled.preventDefault();
    dialog.dispatchEvent(handled);
    await fireEvent.keyDown(screen.getByLabelText("Download"), { key: "ArrowRight" });

    expect(stageImage().getAttribute("src")).toBe(items[0]!.src);
  });

  it("closes the download menu on Escape without closing the dialog, and on navigation", async () => {
    const { container } = renderGallery();
    const dialog = container.querySelector("dialog")!;
    const menu = container.querySelector("details")!;

    menu.open = true;
    await fireEvent.keyDown(screen.getByRole("link", { name: "Download PNG" }), {
      key: "Escape"
    });
    const cancel = new Event("cancel", { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(menu.open).toBe(false);
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(document.activeElement).toBe(menu.querySelector("summary"));

    // Without the menu open, Escape closes the dialog as usual.
    const plainCancel = new Event("cancel", { cancelable: true });
    dialog.dispatchEvent(plainCancel);
    expect(plainCancel.defaultPrevented).toBe(false);

    menu.open = true;
    await fireEvent.click(screen.getByRole("button", { name: "Next image" }));
    expect(menu.open).toBe(false);
  });

  it("stays on a valid image when the list shrinks while open", async () => {
    const { rerender } = renderGallery();
    await fireEvent.click(screen.getByRole("button", { name: "Previous image" }));
    expect(stageImage().getAttribute("src")).toBe(items[2]!.src);

    await rerender({ items: [items[0]!, items[1]!] });
    expect(stageImage().getAttribute("src")).toBe(items[1]!.src);
    expect(screen.getByTestId("gallery-dialog-stage").parentElement?.textContent).toContain(
      "2 / 2"
    );

    await rerender({ items: [items[0]!] });
    expect(stageImage().getAttribute("src")).toBe(items[0]!.src);
    expect(screen.queryByRole("button", { name: "Next image" })).toBeNull();
  });
});
