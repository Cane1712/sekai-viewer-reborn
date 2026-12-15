import { cleanup, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { currentSiteUpdate, siteUpdates } from "#content/lib/site-updates.js";

const overrides = vi.hoisted(() => ({ messages: {} as Record<string, string> }));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const { siteUpdates: updates } = await import("#content/lib/site-updates.js");
  const runtime = await import("#classic/i18n/runtime.js");
  const messages: Record<string, string> = {
    ...runtime.getEnglishMessages("/updates"),
    ...Object.fromEntries(
      updates.flatMap((update) => [
        [update.titleKey, `Title ${update.version}`],
        [update.summaryKey, `Summary ${update.version}`],
        ...update.changeKeys.map((key) => [key, `Change ${key}`])
      ])
    )
  };
  const t = (key: string, fallback?: string): string =>
    overrides.messages[key] ?? messages[key] ?? fallback ?? key;
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import UpdatesPage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
  overrides.messages = {};
});

const renderPage = (siteVersion: string) =>
  render(UpdatesPage, { data: { siteVersion } as unknown as PageData });

const currentBadgeVersions = (): string[] =>
  screen
    .getAllByRole("article")
    .filter((article) => within(article).queryByText("Current") !== null)
    .map((article) => article.querySelector("p")?.textContent?.replace("Version", "").trim() ?? "");

describe("Update log page", () => {
  it("lists every release newest-first in one ordered list of cards", () => {
    renderPage(currentSiteUpdate.version);

    const timeline = screen.getByRole("list", { name: "Update log" });
    expect(timeline.tagName).toBe("OL");
    const entries = Array.from(timeline.children);
    expect(entries).toHaveLength(siteUpdates.length);

    siteUpdates.forEach((update, index) => {
      const article = within(entries[index] as HTMLElement).getByRole("article");
      expect(article.classList.contains("cv-card")).toBe(true);
      expect(within(article).getByRole("heading", { level: 2 }).textContent).toContain(
        `Title ${update.version}`
      );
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
    overrides.messages = { "updates.currentVersion": "Running version" };
    renderPage(currentSiteUpdate.version);

    expect(screen.getByText(`Running version ${currentSiteUpdate.version}`)).toBeTruthy();
  });
});
