// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import HomePage from "./+page.svelte";
import type { PageData } from "./$types";

const data = { siteVersion: "0.0.0-test", globalNotices: [] } as PageData;
const renderHome = () => render(HomePage, { data });

afterEach(() => {
  cleanup();
});

describe("account-site home page", () => {
  it("opens with the page title, description, and the in-preparation notice", () => {
    renderHome();

    expect(screen.getByRole("heading", { level: 1, name: "Sekai Account" })).toBeTruthy();
    expect(screen.getByText("Manage your game account data by region.")).toBeTruthy();
    expect(screen.getByText("In preparation")).toBeTruthy();
  });

  it("shows one tile per region and marks the primary and secondary regions in text", () => {
    renderHome();

    for (const [code, name] of [
      ["JP", "Japanese"],
      ["EN", "Global"],
      ["TW", "Traditional Chinese"],
      ["KR", "Korean"],
      ["CN", "Chinese"]
    ]) {
      const tile = screen.getByRole("article", { name: code });
      expect(within(tile).getByText(name)).toBeTruthy();
      expect(within(tile).getByText(`${code} account tools will appear here.`)).toBeTruthy();
    }
    expect(
      within(screen.getByRole("article", { name: "JP" })).getByText("Primary region")
    ).toBeTruthy();
    expect(
      within(screen.getByRole("article", { name: "EN" })).getByText("Secondary region")
    ).toBeTruthy();
    expect(within(screen.getByRole("article", { name: "TW" })).queryByText(/region$/)).toBeNull();
  });

  it("has exactly one page heading", () => {
    renderHome();

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("shows both markers when one region is primary and secondary", async () => {
    renderHome();

    // The secondary list is the second group of region buttons in the switcher.
    const [, secondaryJp] = screen.getAllByRole("button", { name: "JP", hidden: true });
    await fireEvent.click(secondaryJp);

    const jp = within(screen.getByRole("article", { name: "JP" }));
    expect(jp.getByText("Primary region")).toBeTruthy();
    expect(jp.getByText("Secondary region")).toBeTruthy();
    expect(within(screen.getByRole("article", { name: "EN" })).queryByText(/region$/)).toBeNull();
  });
});
