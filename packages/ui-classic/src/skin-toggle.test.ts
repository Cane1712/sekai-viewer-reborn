import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import SkinToggle from "./SkinToggle.svelte";
import {
  buildCollapsedSectionsCookie,
  buildDrawerOpenCookie,
  CLASSIC_DRAWER_RAIL_ROOT_ATTRIBUTE,
  clearDrawerRailRootAttribute,
  readDocumentShellState
} from "./shell-state";

const labels = { group: "Interface style", classic: "Classic", reborn: "Reborn" };

afterEach(() => {
  cleanup();
  document.cookie = "sekai_drawer_open=; Max-Age=0; Path=/";
  document.cookie = "sekai_nav_collapsed=; Max-Age=0; Path=/";
});

describe("SkinToggle", () => {
  it("marks Classic as the current skin and links Reborn with a full page load", () => {
    render(SkinToggle, { rebornHref: "https://reborn.example/card/jp/4", labels });
    screen.getByRole("group", { name: "Interface style" });
    expect(screen.getByText("Classic").getAttribute("aria-current")).toBe("true");
    const link = screen.getByRole("link", { name: "Reborn" });
    expect(link.getAttribute("href")).toBe("https://reborn.example/card/jp/4");
    expect(link.hasAttribute("data-sveltekit-reload")).toBe(true);
  });

  it("renders nothing without a Reborn address", () => {
    render(SkinToggle, { rebornHref: null, labels });
    expect(screen.queryByRole("group")).toBeNull();
  });
});

describe("shell state in the browser", () => {
  it("reads the saved drawer and sections from document.cookie", () => {
    document.cookie = buildDrawerOpenCookie(false);
    document.cookie = buildCollapsedSectionsCookie(["tools", "about"]);
    expect(readDocumentShellState()).toEqual({
      drawerOpen: false,
      collapsedSections: ["tools", "about"]
    });
  });

  it("falls back to the legacy rail cookie, and clears the before-paint mark", () => {
    document.cookie = "legacy_rail=1; Path=/";
    expect(readDocumentShellState("legacy_rail").drawerOpen).toBe(false);
    document.cookie = "legacy_rail=; Max-Age=0; Path=/";
    document.documentElement.setAttribute(CLASSIC_DRAWER_RAIL_ROOT_ATTRIBUTE, "");
    clearDrawerRailRootAttribute();
    expect(document.documentElement.hasAttribute(CLASSIC_DRAWER_RAIL_ROOT_ATTRIBUTE)).toBe(false);
  });
});
