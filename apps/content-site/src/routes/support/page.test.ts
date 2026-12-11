import { cleanup, render, screen, within } from "@testing-library/svelte";
import type { I18nMessages } from "@platform/i18n-runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";

const providerEnv = vi.hoisted(() => ({ patreon: "", kofi: "" }));

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  get PUBLIC_PATREON_URL() {
    return providerEnv.patreon;
  },
  get PUBLIC_KOFI_URL() {
    return providerEnv.kofi;
  }
}));

import "#lib/icons/mdi.js";
import SupportPage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
  providerEnv.patreon = "";
  providerEnv.kofi = "";
});

const messages: I18nMessages = {
  "shared.shell.home": "Home",
  "shared.shell.opensInNewWindow": "Opens in a new window",
  "support.title": "Support the project",
  "support.description": "Sekai Viewer is an independent Project SEKAI archive.",
  "support.donations": "Donations",
  "support.empty": "Support options are not available right now.",
  "support.emptyHint": "They will appear here when they become available.",
  "support.otherWays": "Other ways to help",
  "support.followX": "Follow on X",
  "support.followXDescription": "Get updates and announcements",
  "support.contributeCode": "Contribute on GitHub",
  "support.contributeCodeDescription": "Report issues or suggest changes"
};

const renderPage = () =>
  render(SupportPage, {
    data: {
      i18nMessages: messages,
      uiLocale: "en",
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES
    } as PageData
  });

describe("Support page", () => {
  it("names the page and its two sections with headings", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Support the project" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Donations" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Other ways to help" })).toBeTruthy();
  });

  it("keeps the X and GitHub links, each with a note and a new-window hint", () => {
    renderPage();

    const otherWays = screen.getByRole("region", { name: "Other ways to help" });
    const links = within(otherWays).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://twitter.com/SekaiViewer",
      "https://github.com/Sekai-World/sekai-viewer-reborn"
    ]);
    for (const link of links) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    }
    expect(links[0]!.textContent).toContain("Follow on X");
    expect(links[0]!.textContent).toContain("Get updates and announcements");
    expect(links[0]!.textContent).toContain("(Opens in a new window)");
    expect(links[1]!.textContent).toContain("Contribute on GitHub");
    expect(links[1]!.textContent).toContain("Report issues or suggest changes");
  });

  it("explains the empty donations panel when no provider is configured", () => {
    renderPage();

    const donations = screen.getByRole("region", { name: "Donations" });
    expect(within(donations).queryAllByRole("link")).toHaveLength(0);
    const status = within(donations).getByRole("status");
    expect(status.textContent).toContain("Support options are not available right now.");
    expect(status.textContent).toContain("They will appear here when they become available.");
  });

  it("lists approved donation providers and drops unapproved ones", () => {
    providerEnv.patreon = "https://www.patreon.com/sekaiviewer";
    providerEnv.kofi = "https://example.com/not-kofi";
    renderPage();

    const donations = screen.getByRole("region", { name: "Donations" });
    expect(within(donations).queryByRole("status")).toBeNull();
    const links = within(donations).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute("href")).toBe("https://www.patreon.com/sekaiviewer");
    expect(links[0]!.textContent).toContain("Patreon");
    expect(links[0]!.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("lists Patreon then Ko-fi when both providers are approved", () => {
    providerEnv.patreon = "https://www.patreon.com/sekaiviewer";
    providerEnv.kofi = "https://ko-fi.com/sekaiviewer";
    renderPage();

    const donations = screen.getByRole("region", { name: "Donations" });
    const links = within(donations).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://www.patreon.com/sekaiviewer",
      "https://ko-fi.com/sekaiviewer"
    ]);
    expect(links[1]!.textContent).toContain("Ko-fi");
    expect(links[1]!.textContent).toContain("(Opens in a new window)");
    expect(links[1]!.getAttribute("target")).toBe("_blank");
    expect(links[1]!.getAttribute("rel")).toBe("noopener noreferrer");
  });
});
