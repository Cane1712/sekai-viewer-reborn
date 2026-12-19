import { fireEvent, render } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CardThumbnail from "./card-thumbnail.svelte";

const flushEffects = async (): Promise<void> => {
  await Promise.resolve();
  await tick();
};

/** Bundled asset URLs differ by bundler path only; keep their file names. */
const normalizeMarkup = (html: string): string =>
  html.replaceAll(/(src|href)="[^"]*\/([^"/]+\.png)"/g, '$1="$2"');

const layeredProps = {
  src: "https://assets.example.test/jp/res001_no001_normal.webp",
  fallbackSrc: "https://assets.example.test/en/res001_no001_normal.webp",
  alt: "Card art",
  attr: "cool",
  rarityType: "rarity_4",
  rarityCount: 4
};

describe("CardThumbnail markup without a composed picture", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the layered thumbnail before it becomes visible", async () => {
    const { container } = render(CardThumbnail, { ...layeredProps, loadMode: "visible" });
    await flushEffects();
    expect(normalizeMarkup(container.innerHTML)).toMatchInlineSnapshot(
      `"<div class="relative relative overflow-hidden rounded-lg bg-base-200 aspect-square" style="max-width: 160px;"><div aria-hidden="true" class="skeleton absolute inset-0 rounded-[inherit] animate-none"></div><!----> <!----> <!----> <!----> <!----><img alt="" aria-hidden="true" class="pointer-events-none absolute inset-0 z-10 size-full object-fill" decoding="async" src="cardFrame_S_4.png"><!----> <svg class="pointer-events-none absolute inset-0 z-20 size-full" aria-hidden="true" viewBox="0 0 152 152"><image x="2" y="0" width="34.23" height="36.36" href="icon_attribute_cool_64.png"></image><!----><!----><image y="120" width="22" height="22" href="rarity_star_normal.png" x="4.34"></image><image y="120" width="22" height="22" href="rarity_star_normal.png" x="26.34"></image><image y="120" width="22" height="22" href="rarity_star_normal.png" x="48.34"></image><image y="120" width="22" height="22" href="rarity_star_normal.png" x="70.34"></image><!----><!----></svg><!----></div>"`
    );
  });

  it("renders a loaded trained birthday thumbnail", async () => {
    const { container } = render(CardThumbnail, {
      ...layeredProps,
      rarityType: "rarity_birthday",
      rarityCount: 1,
      trained: true,
      loadMode: "immediate"
    });
    await flushEffects();
    const image = container.querySelector("img[alt='Card art']");
    if (image) await fireEvent.load(image);
    expect(normalizeMarkup(container.innerHTML)).toMatchInlineSnapshot(
      `"<div class="relative relative overflow-hidden rounded-lg bg-base-200 aspect-square" style="max-width: 160px;"><!----> <!----> <!----><img decoding="async" src="https://assets.example.test/jp/res001_no001_normal.webp" alt="Card art" loading="eager" class="size-full object-cover transition-[opacity,transform] duration-280 ease-out motion-reduce:transition-none in-data-low-motion:transition-none scale-100 opacity-100 "><!----> <!----> <!----><img alt="" aria-hidden="true" class="pointer-events-none absolute inset-0 z-10 size-full object-fill" decoding="async" src="cardFrame_S_bd.png"><!----> <svg class="pointer-events-none absolute inset-0 z-20 size-full" aria-hidden="true" viewBox="0 0 152 152"><image x="2" y="0" width="34.23" height="36.36" href="icon_attribute_cool_64.png"></image><!----><!----><image y="120" width="22" height="22" href="rarity_birthday.png" x="4.34"></image><!----><!----></svg><!----></div>"`
    );
  });

  it("renders a thumbnail without frame and icons", async () => {
    const { container } = render(CardThumbnail, {
      ...layeredProps,
      showFrame: false,
      showIcons: false,
      loadMode: "immediate"
    });
    await flushEffects();
    expect(normalizeMarkup(container.innerHTML)).toMatchInlineSnapshot(
      `"<div class="relative relative overflow-hidden rounded-lg bg-base-200 aspect-square" style="max-width: 160px;"><div aria-hidden="true" class="skeleton absolute inset-0 rounded-[inherit]"></div><!----> <!----> <!----><img decoding="async" src="https://assets.example.test/jp/res001_no001_normal.webp" alt="Card art" loading="eager" class="size-full object-cover transition-[opacity,transform] duration-280 ease-out motion-reduce:transition-none in-data-low-motion:transition-none scale-[1.02] opacity-0 motion-reduce:scale-100 in-data-low-motion:scale-100 "><!----> <!----> <!----> <!----></div>"`
    );
  });

  it("renders the fallback of a missing source", async () => {
    const { container } = render(CardThumbnail, {
      ...layeredProps,
      src: null,
      fallbackSrc: null,
      fallbackLabel: "Unavailable",
      loadMode: "immediate"
    });
    await flushEffects();
    expect(normalizeMarkup(container.innerHTML)).toMatchInlineSnapshot(
      `"<div class="relative relative overflow-hidden rounded-lg bg-base-200 aspect-square" style="max-width: 160px;"><!----> <div class="flex size-full min-h-0 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-base-content/65"><!----><!----> <span class="font-medium">Unavailable</span><!----></div><!----> <!----> <!----> <!----><img alt="" aria-hidden="true" class="pointer-events-none absolute inset-0 z-10 size-full object-fill" decoding="async" src="cardFrame_S_4.png"><!----> <svg class="pointer-events-none absolute inset-0 z-20 size-full" aria-hidden="true" viewBox="0 0 152 152"><image x="2" y="0" width="34.23" height="36.36" href="icon_attribute_cool_64.png"></image><!----><!----><image y="120" width="22" height="22" href="rarity_star_normal.png" x="4.34"></image><image y="120" width="22" height="22" href="rarity_star_normal.png" x="26.34"></image><image y="120" width="22" height="22" href="rarity_star_normal.png" x="48.34"></image><image y="120" width="22" height="22" href="rarity_star_normal.png" x="70.34"></image><!----><!----></svg><!----></div>"`
    );
  });
});

const COMPOSED_SRC = "/img/card/thumbnail/en/res001_no001_normal.webp?r=4&a=cool&v=1";

describe("CardThumbnail with a composed picture", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("draws the composed picture as its one image", async () => {
    const { container } = render(CardThumbnail, {
      ...layeredProps,
      composedSrc: COMPOSED_SRC,
      loadMode: "immediate"
    });
    await flushEffects();

    const images = container.querySelectorAll("img");
    expect(images).toHaveLength(1);
    expect(images[0]?.getAttribute("src")).toBe(COMPOSED_SRC);
    expect(images[0]?.getAttribute("alt")).toBe("Card art");
    expect(images[0]?.getAttribute("loading")).toBe("eager");
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector(".skeleton")).not.toBeNull();

    await fireEvent.load(images[0]!);
    expect(container.querySelector(".skeleton")).toBeNull();
    expect(images[0]?.classList.contains("opacity-100")).toBe(true);
  });

  it("waits for visibility and loads lazily like the layered image", async () => {
    let callback: IntersectionObserverCallback | undefined;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(nextCallback: IntersectionObserverCallback) {
          callback = nextCallback;
        }
        observe = vi.fn();
        disconnect = vi.fn();
      }
    );
    const { container } = render(CardThumbnail, {
      ...layeredProps,
      composedSrc: COMPOSED_SRC,
      loadMode: "visible"
    });
    await flushEffects();
    expect(container.querySelectorAll("img")).toHaveLength(0);
    expect(container.querySelector(".skeleton.animate-none")).not.toBeNull();

    callback?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    await flushEffects();
    const images = container.querySelectorAll("img");
    expect(images).toHaveLength(1);
    expect(images[0]?.getAttribute("loading")).toBe("lazy");
    vi.unstubAllGlobals();
  });

  it("keeps the layers on surfaces without frame or icons", async () => {
    for (const hidden of [{ showFrame: false }, { showIcons: false }]) {
      const { container, unmount } = render(CardThumbnail, {
        ...layeredProps,
        ...hidden,
        composedSrc: COMPOSED_SRC,
        loadMode: "immediate"
      });
      await flushEffects();
      expect(container.querySelector("img[alt='Card art']")?.getAttribute("src")).toBe(
        layeredProps.src
      );
      unmount();
    }
  });

  it("falls back to the layered thumbnail once the composed picture finally fails", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    // The picture is same-origin: a 404 HEAD probe ends its retries at once.
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({ status: 404 } as Response);
    const { container } = render(CardThumbnail, {
      ...layeredProps,
      composedSrc: COMPOSED_SRC,
      fallbackLabel: "Unavailable",
      loadMode: "immediate"
    });
    await flushEffects();

    await fireEvent.error(container.querySelector("img[alt='Card art']")!);
    await flushEffects();

    expect(fetchMock).toHaveBeenCalledWith(
      COMPOSED_SRC,
      expect.objectContaining({ method: "HEAD" })
    );
    const art = container.querySelector("img[alt='Card art']");
    expect(art?.getAttribute("src")).toBe(layeredProps.src);
    expect(container.querySelector('img[src$="/cardFrame_S_4.png"]')).not.toBeNull();
    expect(container.querySelectorAll("svg image")).toHaveLength(5);
    expect(container.querySelector(".skeleton")).not.toBeNull();
    expect(container.textContent).not.toContain("Unavailable");
  });

  it("asks for a same-origin composed picture again at the same address when the renderer is busy", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({ status: 503 } as Response);
    const { container } = render(CardThumbnail, {
      ...layeredProps,
      composedSrc: COMPOSED_SRC,
      loadMode: "immediate"
    });
    await flushEffects();
    const content = () => container.querySelector("img[alt='Card art']")!;

    const first = content();
    await fireEvent.error(first);
    await vi.advanceTimersByTimeAsync(300);
    await flushEffects();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      COMPOSED_SRC,
      expect.objectContaining({ method: "HEAD" })
    );
    expect(content()).not.toBe(first);
    expect(content().getAttribute("src")).toBe(COMPOSED_SRC);
  });

  it("retries a cross-origin composed picture before falling back", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const composedSrc = `https://pictures.example.test${COMPOSED_SRC}`;
    const { container } = render(CardThumbnail, {
      ...layeredProps,
      composedSrc,
      loadMode: "immediate"
    });
    await flushEffects();
    const content = () => container.querySelector("img[alt='Card art']")!;

    // The picture route answers 400 for any extra query key, so the retry asks for the same address
    // on a new element.
    const first = content();
    expect(first.getAttribute("src")).toBe(composedSrc);
    await fireEvent.error(first);
    await vi.advanceTimersByTimeAsync(300);
    await flushEffects();
    expect(content()).not.toBe(first);
    expect(content().getAttribute("src")).toBe(composedSrc);
    await fireEvent.error(content());
    await vi.advanceTimersByTimeAsync(900);
    await flushEffects();
    await fireEvent.error(content());
    await flushEffects();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(content().getAttribute("src")).toBe(layeredProps.src);
  });

  it("tries the composed picture again for another card", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ status: 404 } as Response);
    const { container, rerender } = render(CardThumbnail, {
      ...layeredProps,
      composedSrc: COMPOSED_SRC,
      loadMode: "immediate"
    });
    await flushEffects();
    await fireEvent.error(container.querySelector("img[alt='Card art']")!);
    await flushEffects();
    expect(container.querySelector("img[alt='Card art']")?.getAttribute("src")).toBe(
      layeredProps.src
    );

    const nextComposed = COMPOSED_SRC.replace("res001_no001", "res001_no002");
    await rerender({ composedSrc: nextComposed, src: "/res001_no002_normal.webp" });
    await flushEffects();
    expect(container.querySelector("img[alt='Card art']")?.getAttribute("src")).toBe(nextComposed);
  });
});
