// The loader itself is tested in packages/ui-classic; this checks the site's instance reads this
// build's environment, the language the root layout activates and the shared mode cookie.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL: "https://names.test/content-names"
}));

import { CONTENT_TRANS_MODE_COOKIE_NAME } from "./content-translation";
import {
  currentContentTransMode,
  lookupPageContentTranslation,
  pageContentTransText,
  resetContentTranslationState,
  saveContentTransMode,
  setContentTranslationFetcher,
  setContentTranslationLocale
} from "./content-translation.svelte";

const fetcher = vi.fn<typeof fetch>(async () => new Response("", { status: 404 }));
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const requested = (): string[] => fetcher.mock.calls.map((call) => String(call[0]));

beforeEach(() => {
  document.cookie = `${CONTENT_TRANS_MODE_COOKIE_NAME}=; Path=/; Max-Age=0`;
  localStorage.clear();
  resetContentTranslationState();
  fetcher.mockClear();
  setContentTranslationFetcher(fetcher);
});

afterEach(() => {
  setContentTranslationFetcher(null);
});

describe("content-site content translation", () => {
  it("asks this build's extra names source in the layout's language", async () => {
    setContentTranslationLocale("fr");
    lookupPageContentTranslation("card_prefix:12");
    await settle();
    expect(requested()).toEqual([
      "https://i18n-json.sekai.best/ja/card_prefix.json",
      "https://names.test/content-names/fr/card_prefix.json",
      "https://i18n-json.sekai.best/fr/card_prefix.json"
    ]);
  });

  it("shows the original and loads nothing until the layout names the language", async () => {
    expect(pageContentTransText("card_prefix:12", "Original")).toBe("Original");
    await settle();
    expect(fetcher).not.toHaveBeenCalled();

    setContentTranslationLocale("fr");
    lookupPageContentTranslation("card_prefix:12");
    await settle();
    expect(requested()).not.toContain("https://i18n-json.sekai.best/en/card_prefix.json");
    expect(requested()).toContain("https://i18n-json.sekai.best/fr/card_prefix.json");
  });

  it("loads nothing for a visitor whose saved mode is original", async () => {
    document.cookie = `${CONTENT_TRANS_MODE_COOKIE_NAME}=original; Path=/`;
    setContentTranslationLocale("fr");
    lookupPageContentTranslation("card_prefix:12");
    await settle();
    lookupPageContentTranslation("card_prefix:12");
    await settle();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps the mode in the shared cookie", async () => {
    saveContentTransMode("translated");
    expect(document.cookie).toContain(`${CONTENT_TRANS_MODE_COOKIE_NAME}=translated`);
    localStorage.clear();
    resetContentTranslationState();
    currentContentTransMode();
    await settle();
    expect(currentContentTransMode()).toBe("translated");
  });
});
