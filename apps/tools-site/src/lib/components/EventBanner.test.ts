// @vitest-environment jsdom

import { cleanup, fireEvent, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import EventBanner from "./EventBanner.svelte";

afterEach(cleanup);

describe("EventBanner", () => {
  it("shows the banner as a decorative image", () => {
    const { container } = render(EventBanner, { src: "https://assets.test/banner.webp" });

    const image = container.querySelector("img");
    expect(image?.getAttribute("src")).toBe("https://assets.test/banner.webp");
    expect(image?.getAttribute("alt")).toBe("");
    expect(container.querySelector(".event-banner-placeholder")).toBeNull();
  });

  it("swaps a failed image for the quiet placeholder", async () => {
    const { container } = render(EventBanner, { src: "https://assets.test/missing.webp" });

    await fireEvent.error(container.querySelector("img")!);

    expect(container.querySelector("img")).toBeNull();
    const placeholder = container.querySelector(".event-banner-placeholder");
    expect(placeholder?.getAttribute("aria-hidden")).toBe("true");
  });

  it("shows the placeholder when there is no banner", () => {
    const { container } = render(EventBanner, { src: null });

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".event-banner-placeholder")).not.toBeNull();
  });
});
