import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { createRawSnippet, tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hydration } from "#lib/hydration.js";
import DetailHeroStage from "./DetailHeroStage.svelte";

afterEach(() => {
  cleanup();
  hydration.active = false;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Fails the image's first try and both delayed retries. */
const failImage = async (image: () => HTMLImageElement): Promise<void> => {
  for (const delay of [0, 400, 1100]) {
    await vi.advanceTimersByTimeAsync(delay);
    await fireEvent.error(image());
  }
  await tick();
};
const backdropImage = () => screen.getByTestId("detail-hero-backdrop").querySelector("img")!;

// The heading says whether the stage reported its art as shown.
const children = createRawSnippet((showArt: () => boolean) => ({
  render: () => `<h1 id='stage-title'>${showArt() ? "With art" : "Without art"}</h1>`
}));
const art = { backdrop: "https://assets.example.test/bg.webp" };

const renderStage = (props: Record<string, unknown> = {}) =>
  render(DetailHeroStage, { titleId: "stage-title", testId: "stage", children, ...props });

describe("DetailHeroStage", () => {
  it("is a plain stage card without art", () => {
    renderStage({ contentClass: "custom-layout" });

    const stage = screen.getByTestId("stage");
    expect(stage.getAttribute("aria-labelledby")).toBe("stage-title");
    expect(screen.queryByTestId("detail-hero-backdrop")).toBeNull();
    expect(screen.getByRole("heading").parentElement?.className).toBe("custom-layout");
  });

  it("makes the backdrop a labelled button when it has an action", async () => {
    const onclick = vi.fn();
    renderStage({ art, backdropAction: { label: "Open art", onclick } });

    const backdrop = screen.getByRole("button", { name: "Open art" });
    expect(backdrop.getAttribute("data-testid")).toBe("detail-hero-backdrop");
    await fireEvent.click(backdrop);
    expect(onclick).toHaveBeenCalledTimes(1);
  });

  it("drops the art and reports it once the backdrop has finally failed", async () => {
    vi.useFakeTimers();
    const gallery = { label: "Gallery", onclick: vi.fn() };
    renderStage({ art, gallery, contentClass: "fallback-layout" });

    for (const delay of [0, 400, 1100]) {
      await vi.advanceTimersByTimeAsync(delay);
      await fireEvent.error(screen.getByTestId("detail-hero-backdrop").querySelector("img")!);
    }
    await tick();

    expect(screen.queryByTestId("detail-hero-backdrop")).toBeNull();
    expect(screen.getByRole("heading").parentElement?.className).toBe("fallback-layout");
    // The gallery stays reachable below the text.
    expect(screen.getByRole("button", { name: "Gallery" })).toBeTruthy();
  });

  it("tells its content whether the art is shown", () => {
    renderStage({ art });
    expect(screen.getByRole("heading").textContent).toBe("With art");
    cleanup();

    renderStage();
    expect(screen.getByRole("heading").textContent).toBe("Without art");
  });

  it("hides art created by a client navigation behind the placeholder until it loads", async () => {
    renderStage({ art });

    const backdrop = screen.getByTestId("detail-hero-backdrop");
    expect(backdrop.querySelector(".skeleton")).not.toBeNull();
    expect(backdropImage().classList).toContain("opacity-0");

    await fireEvent.load(backdropImage());
    expect(backdrop.querySelector(".skeleton")).toBeNull();
    expect(backdropImage().classList).toContain("opacity-100");
  });

  it("keeps art the server painted visible over the placeholder while it hydrates", async () => {
    hydration.active = true;
    renderStage({ art });

    const backdrop = screen.getByTestId("detail-hero-backdrop");
    expect(backdrop.querySelector(".skeleton")).not.toBeNull();
    expect(backdropImage().classList).toContain("opacity-100");

    await fireEvent.load(backdropImage());
    expect(backdrop.querySelector(".skeleton")).toBeNull();
    expect(backdropImage().classList).toContain("opacity-100");
  });

  it("puts a retry of server-painted art back behind the placeholder", async () => {
    vi.useFakeTimers();
    hydration.active = true;
    renderStage({ art });

    await fireEvent.error(backdropImage());
    await vi.advanceTimersByTimeAsync(400);
    await tick();

    const backdrop = screen.getByTestId("detail-hero-backdrop");
    expect(backdropImage().getAttribute("src")).not.toBe(art.backdrop);
    expect(backdrop.querySelector(".skeleton")).not.toBeNull();
    expect(backdropImage().classList).toContain("opacity-0");
  });

  it("treats art that is already complete on mount as loaded", () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(2048);
    renderStage({ art: { ...art, logo: "https://assets.example.test/logo.webp" } });

    const backdrop = screen.getByTestId("detail-hero-backdrop");
    expect(backdrop.querySelector(".skeleton")).toBeNull();
    expect(backdropImage().classList).toContain("opacity-100");
    expect(screen.getByTestId("detail-hero-logo").classList).not.toContain("skeleton");
  });

  it("asks for the backdrop first, as the largest image on the page", () => {
    renderStage({ art });

    expect(backdropImage().getAttribute("fetchpriority")).toBe("high");
  });

  it("keeps the art and leaves out a logo that finally fails", async () => {
    vi.useFakeTimers();
    renderStage({ art: { ...art, logo: "https://assets.example.test/logo.webp" } });

    await failImage(() => screen.getByTestId("detail-hero-logo") as HTMLImageElement);

    expect(screen.queryByTestId("detail-hero-logo")).toBeNull();
    expect(backdropImage()).toBeTruthy();
  });

  it("brings the art back for a new source after a failure", async () => {
    vi.useFakeTimers();
    const { rerender } = renderStage({ art });
    await failImage(backdropImage);
    expect(screen.queryByTestId("detail-hero-backdrop")).toBeNull();

    await rerender({ art: { backdrop: "https://assets.example.test/other.webp" } });
    expect(backdropImage().getAttribute("src")).toBe("https://assets.example.test/other.webp");
  });
});
