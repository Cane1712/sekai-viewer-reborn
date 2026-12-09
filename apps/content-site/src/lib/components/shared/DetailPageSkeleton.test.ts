import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/state", () => ({
  page: { data: { uiLocale: "en" }, state: {}, shallow: null }
}));

import DetailPageSkeleton from "./DetailPageSkeleton.svelte";
import {
  STAGE_CARD_CLASS,
  STAGE_CONTENT_ART_CLASS,
  STAGE_CONTENT_JACKET_CLASS,
  STAGE_CONTENT_MEDIA_CLASS
} from "#lib/styles/stage-card.js";

afterEach(() => {
  cleanup();
});

// The tab row is the bordered `h-11` strip between the hero and the Overview columns.
const tabBlocks = (container: HTMLElement): Element[] => {
  const row = container.querySelector(".h-11.border-b");
  return row ? Array.from(row.querySelectorAll(".skeleton")) : [];
};

describe("DetailPageSkeleton", () => {
  it.each([
    ["event", 4],
    ["card", 4],
    ["gacha", 2]
  ] as const)("reserves %s detail's tab row with %i tabs", (kind, count) => {
    const { container } = render(DetailPageSkeleton, { kind });

    expect(screen.getByRole("status", { name: "Loading details..." })).toBeTruthy();
    const tabRow = container.querySelector(".h-11.border-b");
    expect(tabRow?.getAttribute("aria-hidden")).toBe("true");
    expect(tabBlocks(container)).toHaveLength(count);
  });

  it.each(["event", "gacha", "card"] as const)(
    "reserves %s detail's stage with the art above or behind the text",
    (kind) => {
      const { getByTestId } = render(DetailPageSkeleton, { kind });

      const stage = getByTestId("detail-skeleton-stage");
      expect(stage.className).toBe(STAGE_CARD_CLASS);
      expect(stage.querySelector(".-z-10 > .skeleton")).not.toBeNull();
      const content = stage.lastElementChild!;
      for (const token of STAGE_CONTENT_ART_CLASS.split(" ")) {
        expect(content.classList).toContain(token);
      }
    }
  );

  it("reserves the song stage with the square jacket and no backdrop", () => {
    const { getByTestId } = render(DetailPageSkeleton, { kind: "music" });

    const stage = getByTestId("detail-skeleton-stage");
    expect(stage.className).toBe(STAGE_CARD_CLASS);
    expect(stage.firstElementChild?.className).toBe(STAGE_CONTENT_JACKET_CLASS);
    expect(stage.querySelector(".skeleton.aspect-square")).not.toBeNull();
    expect(stage.querySelector(".-z-10")).toBeNull();
  });

  it("reserves the virtual live stage card without a backdrop", () => {
    const { getByTestId } = render(DetailPageSkeleton, { kind: "virtual-live" });

    const stage = getByTestId("detail-skeleton-stage");
    expect(stage.className).toBe(STAGE_CARD_CLASS);
    expect(stage.firstElementChild?.className).toBe(STAGE_CONTENT_MEDIA_CLASS);
    expect(stage.querySelector(".-z-10")).toBeNull();
  });

  it.each(["music", "virtual-live"] as const)("shows no tab row for %s detail", (kind) => {
    const { container } = render(DetailPageSkeleton, { kind });

    expect(tabBlocks(container)).toHaveLength(0);
  });
});
