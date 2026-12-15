// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "$app/state";
import { classicStoryCategoryOrder } from "#classic/story/classic-story.js";
import StorySelectorPage from "./StorySelectorPage.svelte";

const categoryLabels = Object.fromEntries(classicStoryCategoryOrder.map((key) => [key, key])) as {
  [key in (typeof classicStoryCategoryOrder)[number]]: string;
};
const labels = {
  title: "Story Reader",
  breadcrumb: "Breadcrumbs",
  loadFailed: "Failed",
  grid: { character: "Character", selectAll: "All", clear: "Clear", empty: "Empty" }
};

describe("classic story selector page", () => {
  afterEach(() => {
    cleanup();
    page.url = new URL("http://localhost/");
  });

  it("keeps the asked region in the category tiles", () => {
    page.url = new URL("http://localhost/classic/storyreader?region=en");
    render(StorySelectorPage, { kind: "text", categoryLabels, labels });
    expect(screen.getByRole("link", { name: "eventStory" }).getAttribute("href")).toBe(
      "/classic/storyreader/eventStory?region=en"
    );
    expect(screen.getByRole("link", { name: "mysekaiTalk" }).getAttribute("href")).toBe(
      "/classic/storyreader/mysekaiTalk?region=en"
    );
  });

  it("links the categories without a region when none was asked", () => {
    render(StorySelectorPage, { kind: "text", categoryLabels, labels });
    expect(screen.getByRole("link", { name: "eventStory" }).getAttribute("href")).toBe(
      "/classic/storyreader/eventStory"
    );
  });
});
