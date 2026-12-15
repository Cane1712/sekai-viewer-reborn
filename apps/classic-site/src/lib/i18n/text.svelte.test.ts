// `createClassicText` follows its source: a new dictionary or language changes `t`, `tf` and
// `locale` without building the text again.
import { flushSync } from "svelte";
import { describe, expect, it } from "vitest";
import type { ClassicLocale } from "./locales";
import { createClassicText } from "./text.svelte.js";

describe("createClassicText", () => {
  it("translates and formats with the source's current dictionary and language", () => {
    const source = $state<{ uiLocale: ClassicLocale; i18nMessages: Record<string, string> }>({
      uiLocale: "en",
      i18nMessages: { greeting: "Hello", items: "{count, plural, one {# item} other {# items}}" }
    });
    const text = createClassicText(() => source);
    expect(text.locale).toBe("en");
    expect(text.t("greeting")).toBe("Hello");
    expect(text.t("missing", "Fallback")).toBe("Fallback");
    expect(text.tf("items", { count: 2 })).toBe("2 items");

    source.uiLocale = "de";
    source.i18nMessages = {
      greeting: "Hallo",
      items: "{count, plural, one {# Ding} other {# Dinge}}"
    };
    flushSync();
    expect(text.locale).toBe("de");
    expect(text.t("greeting")).toBe("Hallo");
    expect(text.tf("items", { count: 1 })).toBe("1 Ding");
  });
});
