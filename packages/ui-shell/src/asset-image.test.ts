import { fireEvent, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import AssetImage from "./asset-image.svelte";
import AssetImageSettledHost from "./test-fixtures/asset-image-settled-host.svelte";

describe("AssetImage", () => {
  it("applies initial and changed sources without losing retry behavior", async () => {
    const { container, rerender } = render(AssetImage, {
      src: "/first.png",
      fallbackSrc: "/first-fallback.png",
      alt: "Banner"
    });

    await tick();
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/first.png");

    await rerender({ src: "/second.png", fallbackSrc: "/second-fallback.png", alt: "Banner" });
    await tick();
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/second.png");

    await fireEvent.error(container.querySelector("img")!);
    await tick();
    expect(container.querySelector("img")?.getAttribute("src")).toContain("second.png");
  });

  it("keeps interactive visible images behind the IntersectionObserver gate", async () => {
    let intersectionCallback: IntersectionObserverCallback | undefined;
    const observe = vi.fn();
    const disconnect = vi.fn();
    const originalIntersectionObserver = globalThis.IntersectionObserver;

    globalThis.IntersectionObserver = class {
      constructor(callback: IntersectionObserverCallback) {
        intersectionCallback = callback;
      }

      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
      takeRecords = vi.fn(() => []);
    } as unknown as typeof IntersectionObserver;

    try {
      const { container } = render(AssetImage, {
        src: "/interactive.png",
        alt: "Interactive image",
        interactive: true,
        loadMode: "visible"
      });

      await tick();
      expect(container.querySelector("button")).toBeNull();
      expect(container.querySelector("img")).toBeNull();
      expect(observe).toHaveBeenCalledOnce();

      intersectionCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver
      );
      await tick();

      expect(container.querySelector("button")).not.toBeNull();
      expect(container.querySelector("img")?.getAttribute("src")).toBe("/interactive.png");
      expect(disconnect).toHaveBeenCalled();
    } finally {
      globalThis.IntersectionObserver = originalIntersectionObserver;
    }
  });

  it("shows the skeleton placeholder until the image loads, then reports it settled", async () => {
    const { container } = render(AssetImageSettledHost, { src: "/art.png" });
    await tick();

    expect(container.querySelector(".skeleton")).not.toBeNull();
    expect(container.querySelector(".loading-spinner")).toBeNull();
    expect(container.querySelector("output")?.textContent).toBe("pending");

    await fireEvent.load(container.querySelector("img")!);

    expect(container.querySelector(".skeleton")).toBeNull();
    expect(container.querySelector("output")?.textContent).toBe("settled");
  });

  it("reports interactive images settled once the preview image loads", async () => {
    const { container } = render(AssetImageSettledHost, { src: "/art.png", interactive: true });
    await tick();

    expect(container.querySelector(".skeleton")).not.toBeNull();
    expect(container.querySelector("output")?.textContent).toBe("pending");

    await fireEvent.load(container.querySelector("img")!);

    expect(container.querySelector(".skeleton")).toBeNull();
    expect(container.querySelector("output")?.textContent).toBe("settled");
  });

  it("marks an image that loaded before hydration as loaded on mount", async () => {
    const complete = vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    const naturalWidth = vi
      .spyOn(HTMLImageElement.prototype, "naturalWidth", "get")
      .mockReturnValue(320);
    try {
      const { container } = render(AssetImageSettledHost, { src: "/cached.png" });
      await tick();

      expect(container.querySelector(".skeleton")).toBeNull();
      expect(container.querySelector("output")?.textContent).toBe("settled");
    } finally {
      complete.mockRestore();
      naturalWidth.mockRestore();
    }
  });
});
