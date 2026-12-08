import { cleanup, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import TabRowSkeleton from "./tab-row-skeleton.svelte";

afterEach(() => {
  cleanup();
});

describe("TabRowSkeleton", () => {
  it("draws one decorative tab block per tab on the 44px tab row", () => {
    const { container } = render(TabRowSkeleton, { count: 4 });
    const row = container.firstElementChild!;

    expect(row.getAttribute("aria-hidden")).toBe("true");
    expect(row.className).toContain("h-11");
    expect(row.querySelectorAll(".skeleton")).toHaveLength(4);
    expect(row.children[0]!.className).not.toContain("opacity-60");
    expect(row.children[1]!.className).toContain("opacity-60");
  });
});
