import { describe, expect, it, vi } from "vitest";
import packageJson from "../../package.json";

vi.mock("#lib/server/notifications.js", () => ({
  fetchGlobalNotices: vi.fn().mockResolvedValue([])
}));

vi.mock("#lib/story/story-resolver.server.js", () => ({
  getStoryAssetBase: () => "https://storage.example.test"
}));

import { SIDEBAR_COLLAPSED_COOKIE_NAME } from "#lib/i18n/region.js";
import { load } from "../routes/+layout.server";

describe("media-lab-site layout server load", () => {
  it("passes notices, the package version, and the asset base to the site layout, without UI text", async () => {
    const loadEvent = {
      cookies: { get: vi.fn().mockReturnValue(undefined) },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toEqual({
      globalNotices: [],
      preferredRegion: "jp",
      sidebarCollapsed: false,
      dateTimeFormat: { timeFormat: "auto", dateFormat: "auto" },
      siteVersion: packageJson.version,
      assetBase: "https://storage.example.test"
    });
    // The UI language is picked in the browser; the server never reads the locale cookies.
    expect(loadEvent.cookies.get).not.toHaveBeenCalledWith("sekai_ui_locale");
    expect(loadEvent.cookies.get).not.toHaveBeenCalledWith("media_lab_site_ui_locale");
  });

  it("reads the shared region cookie", async () => {
    const cookies: Record<string, string> = {
      sekai_ui_locale: "ko",
      sekai_preferred_region: "tw",
      media_lab_site_ui_locale: "ja-JP"
    };
    const loadEvent = {
      cookies: { get: (name: string) => cookies[name] },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toMatchObject({ preferredRegion: "tw" });
  });

  it("reads the shared date and time format cookies", async () => {
    const cookies: Record<string, string> = { sekai_time_format: "12", sekai_date_format: "dmy" };
    const loadEvent = {
      cookies: { get: (name: string) => cookies[name] },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toMatchObject({
      dateTimeFormat: { timeFormat: "12", dateFormat: "dmy" }
    });
  });

  it("reads the saved collapsed sidebar rail from its cookie", async () => {
    const loadEvent = {
      cookies: {
        get: vi.fn((name: string) => (name === SIDEBAR_COLLAPSED_COOKIE_NAME ? "1" : undefined))
      },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toMatchObject({ sidebarCollapsed: true });
    expect(SIDEBAR_COLLAPSED_COOKIE_NAME).toBe("media_lab_site_sidebar_collapsed");
  });
});
