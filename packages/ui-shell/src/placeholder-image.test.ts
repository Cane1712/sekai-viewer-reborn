import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlaceholderImage from "./placeholder-image.svelte";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const getImage = (container: HTMLElement): HTMLImageElement => container.querySelector("img")!;

const mockImageState = (complete: boolean, naturalWidth: number): void => {
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(complete);
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(naturalWidth);
};

describe("PlaceholderImage", () => {
  it("draws the skeleton on the image until it loads, then fades it in", async () => {
    const { container } = render(PlaceholderImage, {
      src: "/icon.png",
      alt: "",
      class: "size-10"
    });
    await tick();

    const image = getImage(container);
    expect(image.classList.contains("skeleton")).toBe(true);
    expect(image.classList.contains("size-10")).toBe(true);

    await fireEvent.load(image);

    expect(image.classList.contains("skeleton")).toBe(false);
    expect(image.classList.contains("placeholder-image-fade-in")).toBe(true);
  });

  it("fills the parent frame with an overlay and leaves the frame's own classes alone", async () => {
    const frame = document.createElement("span");
    frame.className = "relative rounded-full bg-white";
    document.body.append(frame);
    const { unmount } = render(PlaceholderImage, {
      target: frame,
      props: { src: "/avatar.png", alt: "", placeholder: "parent" }
    });
    await tick();

    const overlay = frame.querySelector(".skeleton");
    expect(overlay).not.toBeNull();
    expect(overlay?.getAttribute("aria-hidden")).toBe("true");
    expect(overlay?.classList.contains("rounded-[inherit]")).toBe(true);
    expect(frame.className).toBe("relative rounded-full bg-white");
    expect(frame.querySelector("img")?.classList.contains("skeleton")).toBe(false);

    await fireEvent.load(frame.querySelector("img")!);

    expect(frame.querySelector(".skeleton")).toBeNull();
    expect(frame.className).toBe("relative rounded-full bg-white");
    unmount();
    frame.remove();
  });

  it("removes the overlay when unmounted while the image is pending", async () => {
    const frame = document.createElement("span");
    document.body.append(frame);
    const { unmount } = render(PlaceholderImage, {
      target: frame,
      props: { src: "/avatar.png", alt: "", placeholder: "parent" }
    });
    await tick();
    expect(frame.querySelector(".skeleton")).not.toBeNull();

    unmount();

    expect(frame.childElementCount).toBe(0);
    expect(frame.classList.contains("skeleton")).toBe(false);
    frame.remove();
  });

  it("keeps a lazy image's placeholder still until it nears the viewport", async () => {
    let intersect: (() => void) | undefined;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          intersect = () =>
            callback([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
        }
        observe = vi.fn();
        disconnect = vi.fn();
      }
    );
    try {
      const { container } = render(PlaceholderImage, {
        src: "/lazy.png",
        alt: "",
        loading: "lazy"
      });
      await tick();

      const image = getImage(container);
      expect(image.classList.contains("skeleton")).toBe(true);
      expect(image.classList.contains("animate-none")).toBe(true);

      intersect?.();
      await tick();

      expect(image.classList.contains("animate-none")).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("drops the fade class once the fade has run, so a moved image does not fade again", async () => {
    const { container } = render(PlaceholderImage, { src: "/icon.png", alt: "" });
    await tick();
    const image = getImage(container);

    await fireEvent.load(image);
    expect(image.classList.contains("placeholder-image-fade-in")).toBe(true);

    const end = new Event("animationend", { bubbles: true });
    Object.defineProperty(end, "animationName", { value: "svelte-hash-placeholder-image-fade-in" });
    await fireEvent(image, end);

    expect(image.classList.contains("placeholder-image-fade-in")).toBe(false);
  });

  it("drops the placeholder and keeps the caller's handler when the image fails", async () => {
    const onerror = vi.fn();
    const { container } = render(PlaceholderImage, { src: "/missing.png", alt: "", onerror });
    await tick();

    await fireEvent.error(getImage(container));

    expect(onerror).toHaveBeenCalledOnce();
    expect(getImage(container).classList.contains("skeleton")).toBe(false);
  });

  it("calls the caller's load handler", async () => {
    const onload = vi.fn();
    const { container } = render(PlaceholderImage, { src: "/icon.png", alt: "", onload });
    await tick();

    await fireEvent.load(getImage(container));

    expect(onload).toHaveBeenCalledOnce();
  });

  it("shows an image that already loaded before mount at once, without placeholder or fade", async () => {
    mockImageState(true, 64);
    const { container } = render(PlaceholderImage, { src: "/cached.png", alt: "" });
    await tick();

    const image = getImage(container);
    expect(image.classList.contains("skeleton")).toBe(false);

    await fireEvent.load(image);
    expect(image.classList.contains("placeholder-image-fade-in")).toBe(false);
  });

  it("shows no placeholder for an image that failed before mount", async () => {
    mockImageState(true, 0);
    const { container } = render(PlaceholderImage, { src: "/broken.png", alt: "" });
    await tick();

    expect(getImage(container).classList.contains("skeleton")).toBe(false);
  });

  it("shows the placeholder again for a new source", async () => {
    const { container, rerender } = render(PlaceholderImage, { src: "/first.png", alt: "" });
    await tick();
    await fireEvent.load(getImage(container));
    expect(getImage(container).classList.contains("skeleton")).toBe(false);

    await rerender({ src: "/second.png", alt: "" });
    await tick();

    expect(getImage(container).classList.contains("skeleton")).toBe(true);
  });
});
