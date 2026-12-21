import { beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  invalidate: vi.fn<(resource: string, keepState?: boolean) => Promise<void>>(async () => {})
}));
vi.mock("$app/navigation", () => navigation);
vi.mock("$app/env/public", () => ({ PUBLIC_SHARED_COOKIE_DOMAIN: "" }));
vi.mock("@platform/ui-shell/shared-settings", () => ({
  SHARED_UI_LOCALE_COOKIE_NAME: "sekai_ui_locale",
  writeSharedSettingCookie: vi.fn()
}));

const { showUiLocale, switchUiLocale, uiLocaleState } = await import("./ui-locale.svelte.js");
const { UI_LOCALE_DEPENDENCY } = await import("./client-locale.js");

describe("interface language", () => {
  beforeEach(() => {
    navigation.invalidate.mockClear();
    uiLocaleState.current = "en";
  });

  it("reloads the text without dropping page.state, which holds the open layers", async () => {
    await switchUiLocale("ja-JP");
    expect(uiLocaleState.current).toBe("ja-JP");
    expect(navigation.invalidate).toHaveBeenCalledExactlyOnceWith(UI_LOCALE_DEPENDENCY, true);
  });

  it("loads a language again when asked to show the one already chosen", async () => {
    uiLocaleState.current = "zh-CN";
    await showUiLocale("zh-CN");
    expect(navigation.invalidate).toHaveBeenCalledExactlyOnceWith(UI_LOCALE_DEPENDENCY, true);
  });
});
