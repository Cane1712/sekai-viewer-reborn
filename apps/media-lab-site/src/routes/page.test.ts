// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import { getLocalI18nMessages, mediaLabI18nNamespaces } from "#lib/i18n/runtime.js";
import Page from "./+page.svelte";

const renderPage = () =>
  render(Page, {
    props: {
      data: {
        uiLocale: "en",
        i18nMessages: getLocalI18nMessages(mediaLabI18nNamespaces)
      } as never
    }
  });

describe("Media Lab home page", () => {
  afterEach(cleanup);

  it("opens with the Media Lab heading and its description", () => {
    renderPage();

    expect(
      screen.getAllByRole("heading", { level: 1 }).map((heading) => heading.textContent?.trim())
    ).toEqual(["Media Lab"]);
    expect(
      screen.getByText("Read Project Sekai stories and preview Live2D and chibi models.")
    ).toBeTruthy();
  });

  it("links every story type the reader offers", () => {
    renderPage();
    const storyReader = screen.getByRole("article", { name: "Story Reader" });

    expect(within(storyReader).getByText("Text and Live2D")).toBeTruthy();
    expect(
      within(storyReader)
        .getAllByRole("link")
        .map((link) => [link.textContent?.trim(), link.getAttribute("href")])
    ).toEqual([
      ["Unit story", "/story-reader/unit"],
      ["Event story", "/story-reader/event"],
      ["Character story", "/story-reader/character"],
      ["Card story", "/story-reader/card"],
      ["Area talk", "/story-reader/area-talk"],
      ["Special story", "/story-reader/special"]
    ]);
  });

  it("opens the Live2D and chibi studios", () => {
    renderPage();

    expect(
      within(screen.getByRole("article", { name: "Live2D Studio" }))
        .getByRole("link", { name: "Open Live2D Studio" })
        .getAttribute("href")
    ).toBe("/live2d");
    expect(
      within(screen.getByRole("article", { name: "Chibi Studio" }))
        .getByRole("link", { name: "Open Chibi Studio" })
        .getAttribute("href")
    ).toBe("/chibi");
  });

  it("marks the 3D asset lab as in preparation without a link", () => {
    renderPage();
    const assetLab = screen.getByRole("region", { name: "3D Asset Lab" });

    expect(within(assetLab).getByText("In preparation")).toBeTruthy();
    expect(within(assetLab).queryByRole("link")).toBeNull();
    expect(within(assetLab).queryByRole("button")).toBeNull();
  });
});
