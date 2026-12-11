import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/svelte";
import type { I18nMessages } from "@platform/i18n-runtime";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";
import { currentSiteUpdate, siteUpdates } from "#lib/site-updates.js";
import UpdatesPage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
});

const sourceMessages = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, "../../../../../packages/i18n-source/content-site/common.json"),
    "utf8"
  )
) as Record<string, string>;

const messages: I18nMessages = {
  "shared.shell.home": "Home",
  "updates.title": "Update log",
  "updates.versionLabel": "Version",
  "updates.currentVersion": "Current version {version}",
  "updates.current": "Current",
  ...Object.fromEntries(
    siteUpdates.flatMap((update) => [
      [update.titleKey, `Title ${update.version}`],
      [update.summaryKey, `Summary ${update.version}`],
      ...update.changeKeys.map((key) => [key, `Change ${key}`])
    ])
  )
};

const renderPage = (siteVersion: string, overrides: I18nMessages = {}) =>
  render(UpdatesPage, {
    data: {
      i18nMessages: { ...messages, ...overrides },
      uiLocale: "en",
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion,
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES
    } as PageData
  });

const currentBadgeVersions = (): string[] =>
  screen
    .getAllByRole("article")
    .filter((article) => within(article).queryByText("Current") !== null)
    .map((article) => article.querySelector("p")?.textContent?.replace("Version", "").trim() ?? "");

describe("Update log page", () => {
  it("lists every release newest-first in one ordered timeline", () => {
    renderPage(currentSiteUpdate.version);

    const timeline = screen.getByRole("list", { name: "Update log" });
    expect(timeline.tagName).toBe("OL");
    const entries = Array.from(timeline.children);
    expect(entries).toHaveLength(siteUpdates.length);
    expect(entries.every((entry) => entry.tagName === "LI")).toBe(true);

    siteUpdates.forEach((update, index) => {
      const article = within(entries[index] as HTMLElement).getByRole("article");
      expect(within(article).getByRole("heading", { level: 2 }).textContent).toContain(
        `Title ${update.version}`
      );
      expect(article.textContent).toContain(`Version ${update.version}`);
      expect(article.textContent).toContain(`Summary ${update.version}`);
      expect(
        within(article)
          .queryAllByRole("listitem")
          .map((item) => item.textContent)
      ).toEqual(update.changeKeys.map((key) => `Change ${key}`));
    });
  });

  it("has one h1 followed by an h2 per release", () => {
    const { container } = renderPage(currentSiteUpdate.version);

    const headings = Array.from(container.querySelectorAll("h1, h2, h3, h4, h5, h6"));
    expect(headings.map((heading) => heading.tagName)).toEqual([
      "H1",
      ...siteUpdates.map(() => "H2")
    ]);
    expect(headings[0]!.textContent?.trim()).toBe("Update log");
  });

  it("shows the running version under the title and marks only its notes as current", () => {
    const olderVersion = siteUpdates[1]!.version;
    renderPage(olderVersion);

    expect(screen.getByText(`Current version ${olderVersion}`)).toBeTruthy();
    expect(currentBadgeVersions()).toEqual([olderVersion]);
  });

  it("falls back to the newest entry when the running version is malformed", () => {
    renderPage("not-a-version");

    expect(screen.getByText(`Current version ${currentSiteUpdate.version}`)).toBeTruthy();
    expect(currentBadgeVersions()).toEqual([currentSiteUpdate.version]);
  });

  it("still shows the version when a translation drops the placeholder", () => {
    renderPage(currentSiteUpdate.version, { "updates.currentVersion": "Running version" });

    expect(screen.getByText(`Running version ${currentSiteUpdate.version}`)).toBeTruthy();
  });

  it("has the page's labels in the English source dictionary", () => {
    expect(sourceMessages["updates.current"]).toBeTypeOf("string");
    expect(sourceMessages["updates.currentVersion"]).toContain("{version}");
  });
});
