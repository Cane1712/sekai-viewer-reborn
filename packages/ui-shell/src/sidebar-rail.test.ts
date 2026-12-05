import { describe, expect, it } from "vitest";
import {
  buildSidebarCollapsedCookie,
  readSidebarCollapsedCookie,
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
