import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import ClassicListGrid from "./ClassicListGrid.svelte";
import Countdown from "./Countdown.svelte";
import DetailRow from "./DetailRow.svelte";
import { gridColumns, maxGridColumns } from "./grid-size.js";
import { listPageHref } from "./list-controller.svelte.js";
import { LIST_MODE_STORAGE_KEY, listModeSetting, parseListMode } from "./list-mode.svelte.js";
import SpoilerTag from "./SpoilerTag.svelte";
import { countdownParts, formatClassicDateTime, isUnreleased, toTime } from "./time.js";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const gridLabels = {
  loadError: "The list could not be loaded.",
  loadMoreError: "More items could not be loaded.",
  retry: "Try again",
  empty: "Nothing found",
  noMore: "No more items",
  pagination: {
    navigation: "Pagination",
    first: "First page",
    previous: "Previous page",
    next: "Next page",
    last: "Last page",
    page: (page: number) => `Go to page ${page}`
  }
};

const itemSnippet = createRawSnippet((name: () => string) => ({
  render: () => `<span>${name()}</span>`
}));
const placeholderSnippet = createRawSnippet(() => ({
  render: () => `<span data-testid="placeholder"></span>`
}));

describe("grid sizes", () => {
  it("inherits sizes upward from xs as MUI Grid does", () => {
    expect(gridColumns({ xs: 6, sm: 4, md: 3, lg: 2 })).toEqual({
      xs: 2,
      sm: 3,
      md: 4,
      lg: 6,
      xl: 6
    });
    expect(gridColumns({ xs: 12, md: 4 })).toMatchObject({ sm: 1, md: 3, xl: 3 });
    expect(maxGridColumns({ xs: 12, md: 4, lg: 3 })).toBe(4);
  });
});

describe("list mode", () => {
  it("reads the saved mode and falls back to infinite scroll", () => {
    expect(parseListMode("pages")).toBe("pages");
    expect(parseListMode("other")).toBe("infinite");
    listModeSetting.set("pages");
    expect(localStorage.getItem(LIST_MODE_STORAGE_KEY)).toBe("pages");
    listModeSetting.set("infinite");
  });

  it("builds page links that keep the filters and drop page 1", () => {
    const url = new URL("http://localhost/stamps/jp?category=text&page=2");
    expect(listPageHref(url, 3)).toBe("/stamps/jp?category=text&page=3");
    expect(listPageHref(url, 1)).toBe("/stamps/jp?category=text");
  });
});

describe("time helpers", () => {
  it("reads seconds and milliseconds and finds spoilers", () => {
    expect(toTime(1_700_000_000)).toBe(1_700_000_000_000);
    expect(toTime(null)).toBeNull();
    expect(isUnreleased(2_000, 1_000)).toBe(true);
    expect(isUnreleased(null)).toBe(false);
    expect(formatClassicDateTime(Date.UTC(2024, 0, 2, 3, 4, 5), "en-US", "UTC")).toContain(
      "1/2/2024"
    );
  });

  it("splits what is left into days, hours, minutes and seconds", () => {
    expect(countdownParts(90_061_000, 0)).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 1 });
    expect(countdownParts(0, 1)).toBeNull();
  });
});

describe("ClassicListGrid", () => {
  const base = {
    key: (item: string) => item,
    item: itemSnippet as never,
    placeholder: placeholderSnippet,
    onloadmore: () => {},
    onretry: () => {},
    labels: gridLabels,
    ariaLabel: "Results"
  };

  it("shows the end text once nothing more can load in infinite mode", () => {
    render(ClassicListGrid<string>, {
      ...base,
      items: ["a", "b"],
      status: "ready",
      hasMore: false,
      mode: "infinite"
    });
    expect(screen.getByRole("list", { name: "Results" }).children).toHaveLength(2);
    expect(screen.getByText("No more items")).toBeTruthy();
    expect(screen.queryByTestId("list-placeholders")).toBeNull();
  });

  it("shows pagination links in pages mode", () => {
    render(ClassicListGrid<string>, {
      ...base,
      items: ["a"],
      status: "ready",
      hasMore: true,
      mode: "pages",
      page: 2,
      pageCount: 3,
      hrefForPage: (page: number) => `/list?page=${page}`
    });
    expect(screen.getByRole("link", { name: "Go to page 3" }).getAttribute("href")).toBe(
      "/list?page=3"
    );
    expect(screen.queryByText("No more items")).toBeNull();
  });

  it("offers a retry when the list fails", async () => {
    let retried = false;
    render(ClassicListGrid<string>, {
      ...base,
      onretry: () => (retried = true),
      items: [],
      status: "error",
      hasMore: false,
      mode: "infinite"
    });
    await fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retried).toBe(true);
  });
});

describe("detail pieces", () => {
  it("renders a label/value row with its divider", () => {
    const { container } = render(DetailRow, { label: "ID", value: 12 });
    expect(container.querySelector(".cv-grid-out-label")?.textContent).toBe("ID");
    expect(container.querySelector(".cv-grid-out-value")?.textContent?.trim()).toBe("12");
    expect(container.querySelector("hr.cv-grid-out-divider")).not.toBeNull();
  });

  it("shows the spoiler tag only before release", () => {
    render(SpoilerTag, { label: "Spoiler", releaseAt: Date.now() + 60_000 });
    expect(screen.getByText("Spoiler")).toBeTruthy();
    cleanup();
    render(SpoilerTag, { label: "Spoiler", releaseAt: Date.now() - 60_000 });
    expect(screen.queryByText("Spoiler")).toBeNull();
  });

  it("counts down to a future end", () => {
    render(Countdown, {
      end: Date.now() + 2 * 86_400_000 + 5_000,
      labels: { day: "Days", hour: "Hours", minute: "Minutes", second: "Seconds" }
    });
    expect(screen.getByRole("timer").textContent).toContain("Days");
  });
});
