import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/state", () => ({
  page: { data: { uiLocale: "en" }, state: {}, shallow: null }
}));

import DetailPageSkeleton from "./DetailPageSkeleton.svelte";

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
    ["event", 5],
    ["card", 4],
    ["gacha", 3]
  ] as const)("reserves %s detail's tab row with %i tabs", (kind, count) => {
    const { container } = render(DetailPageSkeleton, { kind });

    expect(screen.getByRole("status", { name: "Loading details..." })).toBeTruthy();
    const tabRow = container.querySelector(".h-11.border-b");
    expect(tabRow?.getAttribute("aria-hidden")).toBe("true");
    expect(tabBlocks(container)).toHaveLength(count);
  });

  it.each(["music", "virtual-live"] as const)("shows no tab row for %s detail", (kind) => {
    const { container } = render(DetailPageSkeleton, { kind });

    expect(tabBlocks(container)).toHaveLength(0);
  });
});
