import { afterEach, describe, expect, it } from "vitest";
import {
  buildSidebarCollapsedCookie,
  clearSidebarCollapsedRootAttribute,
  readDocumentSidebarCollapsed,
  readSidebarCollapsedCookie,
  SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE,
  SIDEBAR_COLLAPSED_COOKIE_MAX_AGE_SECONDS
} from "./sidebar-rail";

const cookiesWith = (value: string | undefined) => ({
  get: (name: string) => (name === "test_site_sidebar_collapsed" ? value : undefined)
});

describe("sidebar rail cookie", () => {
  it("reads only a saved collapsed rail as collapsed", () => {
    expect(readSidebarCollapsedCookie(cookiesWith("1"), "test_site_sidebar_collapsed")).toBe(true);
    expect(readSidebarCollapsedCookie(cookiesWith("0"), "test_site_sidebar_collapsed")).toBe(false);
    expect(readSidebarCollapsedCookie(cookiesWith("yes"), "test_site_sidebar_collapsed")).toBe(
      false
    );
    expect(readSidebarCollapsedCookie(cookiesWith(undefined), "test_site_sidebar_collapsed")).toBe(
      false
    );
  });

  it("builds a site-wide, one-year, SameSite=Lax cookie", () => {
    expect(SIDEBAR_COLLAPSED_COOKIE_MAX_AGE_SECONDS).toBe(31_536_000);
    expect(buildSidebarCollapsedCookie("test_site_sidebar_collapsed", true)).toBe(
      "test_site_sidebar_collapsed=1; Path=/; Max-Age=31536000; SameSite=Lax"
    );
    expect(buildSidebarCollapsedCookie("test_site_sidebar_collapsed", false)).toBe(
      "test_site_sidebar_collapsed=0; Path=/; Max-Age=31536000; SameSite=Lax"
    );
  });
});

describe("sidebar rail state in the browser", () => {
  afterEach(() => {
    document.cookie = "test_site_sidebar_collapsed=; Path=/; Max-Age=0";
    document.documentElement.removeAttribute(SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE);
  });

  it("reads the saved collapsed rail from the document cookie", () => {
    expect(readDocumentSidebarCollapsed("test_site_sidebar_collapsed")).toBe(false);
    document.cookie = buildSidebarCollapsedCookie("test_site_sidebar_collapsed", true);
    expect(readDocumentSidebarCollapsed("test_site_sidebar_collapsed")).toBe(true);
    document.cookie = buildSidebarCollapsedCookie("test_site_sidebar_collapsed", false);
    expect(readDocumentSidebarCollapsed("test_site_sidebar_collapsed")).toBe(false);
  });

  it("removes the head script's collapsed mark from the root", () => {
    document.documentElement.setAttribute(SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE, "");
    clearSidebarCollapsedRootAttribute();
    expect(document.documentElement.hasAttribute("data-sidebar-collapsed")).toBe(false);
  });
});
