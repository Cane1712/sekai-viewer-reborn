import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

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
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/support"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import "#lib/icons/mdi.js";
import type { PatronListResult } from "#classic/server/patrons.js";
import SupportPage from "./+page.svelte";
import type { PageData } from "./$types";

afterEach(() => {
  cleanup();
  providerEnv.patreon = "";
  providerEnv.kofi = "";
});

const renderPage = (
  patrons: Promise<PatronListResult> = Promise.resolve({ status: "unavailable" })
) => render(SupportPage, { data: { patrons } as unknown as PageData });

const headings = (): string[] =>
  screen
    .getAllByRole("heading")
    .map((heading) => heading.textContent?.replace(/\s+/g, " ").trim() ?? "");

const baseHeadings = ["Support", "Patreon", "Translation", "Development", "Follow on X"];

describe("Support page", () => {
  it("has classic's header, intro, translation and development sections, and Reborn's X link", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Support" })).toBeTruthy();
    expect(screen.getByText(/If you love Sekai Viewer/)).toBeTruthy();
    expect(headings()).toEqual(baseHeadings);
    const externalLinks = screen
      .getAllByRole("link")
      .filter((link) => /^https:\/\/(github|twitter)\.com\//.test(link.getAttribute("href") ?? ""))
      .map((link) => [
        link.getAttribute("href"),
        link.getAttribute("target"),
        link.getAttribute("rel")
      ]);
    expect(externalLinks).toEqual([
      ["https://github.com/Sekai-World/sekai-i18n-reborn", "_blank", "noopener noreferrer"],
      ["https://github.com/Sekai-World/sekai-viewer-reborn", "_blank", "noopener noreferrer"],
      ["https://twitter.com/SekaiViewer", "_blank", "noopener noreferrer"]
    ]);
  });

  it("always shows Patreon, with the home shortcut's link when none is configured", () => {
    renderPage();

    expect(screen.getByRole("link", { name: /Become a Patron!/ }).getAttribute("href")).toBe(
      "https://www.patreon.com/bePatron?u=6503151"
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("lists supporters by classic's tiers, N/A for an empty tier", async () => {
    renderPage(
      Promise.resolve({
        status: "ready",
        patrons: [
          { id: 1, name: "Alpha", tier: "Happy", avatarUrl: "https://example.com/a.png" },
          { id: 2, name: "Beta", tier: "Smile", avatarUrl: null },
          { id: 3, name: "Gamma", tier: "Unknown", avatarUrl: null }
        ]
      })
    );

    expect(await screen.findByText("Alpha")).toBeTruthy();
    expect(headings()).toEqual([
      "Support",
      "Patreon",
      "Tier Happy",
      "Tier Lucky",
      "Tier Smile",
      "Tier Yay",
      "Translation",
      "Development",
      "Follow on X"
    ]);
    expect(screen.getByRole("img", { name: "Alpha" }).getAttribute("src")).toBe(
      "https://example.com/a.png"
    );
    expect(screen.getByText("Beta")).toBeTruthy();
    expect(screen.queryByText("Gamma")).toBeNull();
    expect(screen.getAllByText("N/A")).toHaveLength(2);
  });

  it("says the supporter list failed to load", async () => {
    renderPage(Promise.resolve({ status: "error" }));

    expect(await screen.findByText("Failed loading patron list!")).toBeTruthy();
  });

  it("shows approved providers and drops unapproved ones", () => {
    providerEnv.patreon = "https://www.patreon.com/sekaiviewer";
    providerEnv.kofi = "https://example.com/not-kofi";
    renderPage();

    expect(headings()).toEqual(baseHeadings);
    const patron = screen.getByRole("link", { name: /Become a Patron!/ });
    expect(patron.getAttribute("href")).toBe("https://www.patreon.com/sekaiviewer");
    expect(patron.textContent).toContain("(Opens in a new window)");
  });

  it("lists Patreon then Ko-fi when both are approved", () => {
    providerEnv.patreon = "https://www.patreon.com/sekaiviewer";
    providerEnv.kofi = "https://ko-fi.com/sekaiviewer";
    renderPage();

    expect(headings()).toEqual([
      "Support",
      "Patreon",
      "Ko-fi",
      "Translation",
      "Development",
      "Follow on X"
    ]);
    expect(screen.getByRole("link", { name: /Support on Ko-fi/ }).getAttribute("href")).toBe(
      "https://ko-fi.com/sekaiviewer"
    );
  });
});
