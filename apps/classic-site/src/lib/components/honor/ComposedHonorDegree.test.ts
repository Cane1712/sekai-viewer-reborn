import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPOSED_RETRY_DELAY_MS } from "#classic/composed-picture.svelte.js";
import { failComposedPicture } from "#classic/test/composed-picture.js";

const publicEnv = vi.hoisted(() => ({ PUBLIC_COMPOSED_CARD_THUMBNAILS: "true" }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get PUBLIC_COMPOSED_CARD_THUMBNAILS() {
    return publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS;
  }
}));

import ComposedHonorDegree from "./ComposedHonorDegree.svelte";

const honor = {
  kind: "normal",
  honorType: "event",
  assetBundleName: "honor_bg_event_0001",
  group: { frameName: null },
  frameBundlePath: "local/honor",
  rarity: 3,
  level: 1,
  rankAsset: { bundlePath: "honor/honor_top_000001", resourceName: "rank_sub.png" }
} as const;

type Props = Partial<Parameters<typeof ComposedHonorDegree>[1]>;
const renderHonor = (props: Props = {}) =>
  render(ComposedHonorDegree, {
    honor,
    region: "tw",
    resolveAsset: (bundle: string, resource: string) => `/${bundle}/${resource}`,
    label: "Event title",
    class: "extra",
    ...props
  });
const honorContainer = (props: Props = {}) => renderHonor(props).container;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
});

describe("ComposedHonorDegree", () => {
  it("draws one composed picture of the slot, sized as the layered honor", () => {
    const image = honorContainer({ slot: "sub2", size: "M" }).querySelector("img");
    expect(image?.getAttribute("src")).toBe(
      "/classic/img/honor/event/tw/sub.webp?b=honor_bg_event_0001&rk=honor_top_000001&r=4&v=1"
    );
    expect(image?.getAttribute("alt")).toBe("Event title");
    expect(image?.getAttribute("style")).toContain("width: 144px; height: 64px");
    expect(image?.classList.contains("extra")).toBe(true);
  });

  it("gives a decorative picture no accessible name", () => {
    const image = honorContainer({ decorative: true }).querySelector("img");
    expect(image?.getAttribute("src")).toMatch(/^\/classic\/img\/honor\/event\/tw\/main\.webp\?/);
    expect(image?.getAttribute("alt")).toBe("");
    expect(image?.hasAttribute("title")).toBe(false);
  });

  it("draws the layers while composed pictures are off", () => {
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "false";
    const container = honorContainer();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg[aria-label='Event title']")).not.toBeNull();
  });

  it("draws the layers for an honor the picture cannot name", () => {
    const container = honorContainer({ honor: { ...honor, assetBundleName: null } });
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg[aria-label='Event title']")).not.toBeNull();
  });

  it("hides a failed picture, requests it once more at the same URL, then draws the layers", async () => {
    const container = honorContainer();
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
    expect(container.querySelector("svg[aria-label='Event title']")).not.toBeNull();
  });

  it("starts afresh for another honor after a final failure", async () => {
    const { container, rerender } = renderHonor();
    await failComposedPicture(container);
    await rerender({ region: "jp" });
    expect(container.querySelector("img")?.getAttribute("src")).toMatch(
      /^\/classic\/img\/honor\/event\/jp\/main\.webp\?/
    );
  });
});
