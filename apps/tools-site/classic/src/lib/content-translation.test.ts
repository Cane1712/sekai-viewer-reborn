// The loader itself is tested in packages/ui-classic; this checks the site's instance reads this
// build's environment, the root layout's language and the shared mode cookie.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL: "https://names.test/content-names"
}));

import { page } from "$app/state";
import { CONTENT_TRANS_MODE_COOKIE_NAME } from "./content-translation";
import {
  currentContentTransMode,
  lookupPageContentTranslation,
  resetContentTranslationState,
  saveContentTransMode,
  setContentTranslationFetcher
} from "./content-translation.svelte";

const fetcher = vi.fn<typeof fetch>(async () => new Response("", { status: 404 }));
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  document.cookie = `${CONTENT_TRANS_MODE_COOKIE_NAME}=; Path=/; Max-Age=0`;
  localStorage.clear();
  resetContentTranslationState();
  fetcher.mockClear();
  setContentTranslationFetcher(fetcher);
});

afterEach(() => {
  setContentTranslationFetcher(null);
  page.data = {};
});

describe("tools-site content translation", () => {
  it("asks this build's extra names source in the layout's language", async () => {
    page.data = { uiLocale: "fr" };
    lookupPageContentTranslation("card_prefix:12");
    await settle();
    expect(fetcher.mock.calls.map((call) => String(call[0]))).toEqual([
      "https://i18n-json.sekai.best/ja/card_prefix.json",
      "https://names.test/content-names/fr/card_prefix.json",
      "https://i18n-json.sekai.best/fr/card_prefix.json"
    ]);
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
