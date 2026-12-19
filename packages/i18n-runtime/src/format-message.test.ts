import { describe, expect, it } from "vitest";
import {
  createI18nFormatter,
  formatMessage,
  resolveFormatLocale,
  type I18nMessageValues
} from "./index";

const loose = (values: Record<string, unknown>): I18nMessageValues => values as I18nMessageValues;
const comics = "{count, plural, one {# comic} other {# comics}}";
const russianFiles = "{count, plural, one {# файл} few {# файла} many {# файлов} other {# файла}}";

describe("formatMessage", () => {
  it("selects English one and other forms, including zero", () => {
    expect(formatMessage(comics, { count: 0 }, "en")).toBe("0 comics");
    expect(formatMessage(comics, { count: 1 }, "en")).toBe("1 comic");
    expect(formatMessage(comics, { count: 2 }, "en")).toBe("2 comics");
  });

  it("selects Russian one, few, and many forms", () => {
    expect(formatMessage(russianFiles, { count: 1 }, "ru")).toBe("1 файл");
    expect(formatMessage(russianFiles, { count: 3 }, "ru")).toBe("3 файла");
    expect(formatMessage(russianFiles, { count: 5 }, "ru")).toBe("5 файлов");
    expect(formatMessage(russianFiles, { count: 21 }, "ru")).toBe("21 файл");
    expect(formatMessage(russianFiles, { count: 22 }, "ru")).toBe("22 файла");
  });

  it("uses the other form for languages without plural categories", () => {
    const message = "{count, plural, other {#件}}";
    expect(formatMessage(message, { count: 1 }, "ja-JP")).toBe("1件");
    expect(formatMessage(message, { count: 12 }, "ja-JP")).toBe("12件");
  });

  it("groups large numbers the same way Intl.NumberFormat does for the locale", () => {
    for (const locale of ["en", "de", "sk-SK", "ja-JP", "ar"]) {
      expect(formatMessage(comics, { count: 1234567 }, locale)).toBe(
        `${new Intl.NumberFormat(locale).format(1234567)} comics`
      );
    }
    expect(formatMessage(comics, { count: 1234567 }, "en")).toBe("1,234,567 comics");
  });

  it("formats two plurals in one message", () => {
    const message =
      "{count, plural, one {# mission} other {# missions}} · {goals, plural, one {# level goal} other {# level goals}}";
    expect(formatMessage(message, { count: 1, goals: 3 }, "en")).toBe("1 mission · 3 level goals");
    expect(formatMessage(message, { count: 4, goals: 1 }, "en")).toBe("4 missions · 1 level goal");
  });

  it("mixes a plural with a plain placeholder", () => {
    const message = "{name}: {count, plural, one {# member} other {# members}}";
    expect(formatMessage(message, { name: "Leo/need", count: 1 }, "en")).toBe("Leo/need: 1 member");
  });

  it("replaces every occurrence of plain placeholders and leaves plain text unchanged", () => {
    expect(formatMessage("{count} of {count}", { count: 3 }, "en")).toBe("3 of 3");
    expect(formatMessage("Page {page} of {total}", { page: 2, total: 9 }, "en")).toBe(
      "Page 2 of 9"
    );
    expect(formatMessage("No placeholders here", {}, "en")).toBe("No placeholders here");
    expect(formatMessage("No placeholders here", { count: 1 }, "en")).toBe("No placeholders here");
  });

  it("renders a legacy plain translation of an ICU source key", () => {
    // The English source is ICU, but an older translation may still be "{count}件".
    expect(formatMessage("{count}件", { count: 1 }, "ja-JP")).toBe("1件");
    expect(formatMessage("{count}件", { count: 12345 }, "ja-JP")).toBe("12,345件");
    expect(formatMessage("{count} cómics", { count: 1 }, "es")).toBe("1 cómics");
  });

  it("formats plain number values for the locale and keeps string values as given", () => {
    expect(formatMessage("{count} Comics", { count: 12345 }, "de")).toBe("12.345 Comics");
    expect(formatMessage("{name} ({count})", { name: "1234", count: 1234 }, "en")).toBe(
      "1234 (1,234)"
    );
  });

  it("keeps apostrophes in plain and ICU messages", () => {
    expect(formatMessage("Don't show {count} again", { count: 2 }, "en")).toBe(
      "Don't show 2 again"
    );
    expect(
      formatMessage(
        "{count, plural, one {l'unique titre} other {les # titres d'honneur}}",
        { count: 2 },
        "fr"
      )
    ).toBe("les 2 titres d'honneur");
    expect(
      formatMessage("{count, plural, one {l'unique titre} other {# titres}}", { count: 1 }, "fr")
    ).toBe("l'unique titre");
  });

  it("reduces a malformed message to readable text when there is no fallback", () => {
    const malformed = "{count, plural, one {# comic} other {# comics}";
    expect(formatMessage(malformed, { count: 2 }, "en")).toBe("2 comics");
    expect(formatMessage(malformed, { count: 1 }, "en")).toBe("1 comic");
    expect(formatMessage("{count, plural, one {# comic}} {count}", { count: 2 }, "en")).toBe(
      "2 comic 2"
    );
  });

  it("falls back to the English message when a translation does not parse", () => {
    // An unescaped apostrophe before `#` starts an ICU quote and breaks the message.
    const french = "{count, plural, one {# titre} other {jusqu'# titres}}";
    expect(formatMessage(french, { count: 3 }, "fr", comics)).toBe("3 comics");
    expect(formatMessage(french, { count: 1 }, "fr", comics)).toBe("1 comic");
  });

  it("falls back when a plural value is not a usable number", () => {
    expect(formatMessage(comics, { count: Number.NaN }, "en")).toBe("{count} comics");
    // Only a plain integer string selects a form; a grouped string keeps the other form.
    expect(formatMessage(comics, loose({ count: "1,234" }), "en")).toBe("1,234 comics");
    expect(formatMessage(comics, loose({ count: "12" }), "en")).toBe("12 comics");
    expect(formatMessage(comics, loose({ count: "1" }), "en")).toBe("1 comic");
  });

  it("leaves no ICU syntax in the output when a value is missing", () => {
    for (const output of [
      formatMessage(comics, {}, "en"),
      formatMessage(comics, {}, "en", comics),
      formatMessage("{name}: {count, plural, one {# member} other {# members}}", { count: 1 }, "en")
    ]) {
      expect(output).not.toMatch(/plural|[{,]\s*(one|other)\s*\{|#/);
    }
    expect(formatMessage(comics, {}, "en")).toBe("{count} comics");
    expect(
      formatMessage("{name}: {count, plural, one {# member} other {# members}}", { count: 1 }, "en")
    ).toBe("{name}: 1 member");
    expect(formatMessage("{count} comics", {}, "en")).toBe("{count} comics");
    expect(formatMessage("{count} of {total}", { count: 1000 }, "en")).toBe("1,000 of {total}");
  });

  it("substitutes placeholders in one pass", () => {
    expect(formatMessage("{name} has {count}", { name: "{count}", count: 2 }, "en")).toBe(
      "{count} has 2"
    );
  });

  it("selects Arabic zero, one, two, few, many, and other forms", () => {
    const message =
      "{count, plural, zero {لا شيء} one {واحد} two {اثنان} few {# قليل} many {# كثير} other {# آخر}}";
    expect(formatMessage(message, { count: 0 }, "ar")).toBe("لا شيء");
    expect(formatMessage(message, { count: 1 }, "ar")).toBe("واحد");
    expect(formatMessage(message, { count: 2 }, "ar")).toBe("اثنان");
    expect(formatMessage(message, { count: 3 }, "ar")).toBe(
      `${new Intl.NumberFormat("ar").format(3)} قليل`
    );
    expect(formatMessage(message, { count: 11 }, "ar")).toBe(
      `${new Intl.NumberFormat("ar").format(11)} كثير`
    );
    expect(formatMessage(message, { count: 100 }, "ar")).toBe(
      `${new Intl.NumberFormat("ar").format(100)} آخر`
    );
  });

  it("falls back to English plural rules for an unsupported locale", () => {
    expect(formatMessage(comics, { count: 1 }, "xx-unknown")).toBe("1 comic");
    expect(formatMessage(comics, { count: 2 }, "")).toBe("2 comics");
    expect(formatMessage(comics, { count: 2 }, "not a locale")).toBe("2 comics");
  });

  it("returns the same text when a compiled message is reused", () => {
    expect(formatMessage(comics, { count: 1 }, "en")).toBe("1 comic");
    expect(formatMessage(comics, { count: 1 }, "en")).toBe("1 comic");
  });
});

describe("formatMessage fallback reduction", () => {
  it("reduces a branch that is never closed", () => {
    expect(formatMessage("{count, plural, other {# comics", { count: 4 }, "en")).toBe("4 comics");
  });

  it("reduces selects, ordinals, exact matches, and offsets", () => {
    // Each message lacks an `other` branch somewhere, so it does not parse and is reduced.
    expect(formatMessage("{kind, select, card {Card} music {Song}}", { kind: "music" }, "en")).toBe(
      "Song"
    );
    expect(formatMessage("{kind, select, card {Card} music {Song}}", {}, "en")).toBe("Card");
    expect(formatMessage("{place, selectordinal, one {#st} two {#nd}}", { place: 2 }, "en")).toBe(
      "2nd"
    );
    expect(formatMessage("{count, plural, =0 {None} one {# comic}}", { count: 0 }, "en")).toBe(
      "None"
    );
    expect(
      formatMessage("{count, plural, offset:1 one {# comic} few {# few}}", { count: 1 }, "en")
    ).toBe("1 comic");
    expect(formatMessage("{count, plural, one", { count: 1 }, "en")).toBe("");
    expect(formatMessage("{count, plural, one # comic}", { count: 1 }, "en")).toBe("# comic");
  });

  it("drops stray braces but keeps placeholders it cannot fill", () => {
    expect(formatMessage("{count, plural, one {# comic}} by {author} }", { count: 1 }, "en")).toBe(
      "1 comic by {author} "
    );
  });

  it("keeps formatting correctly after many distinct messages are cached", () => {
    for (let index = 0; index < 1005; index += 1) {
      expect(
        formatMessage(
          `{count, plural, one {# item ${index}} other {# items ${index}}}`,
          { count: 2 },
          "en"
        )
      ).toBe(`2 items ${index}`);
    }
    expect(formatMessage(comics, { count: 1 }, "en")).toBe("1 comic");
  });
});

describe("resolveFormatLocale", () => {
  it("maps app locale ids to locales Intl supports", () => {
    expect(resolveFormatLocale("ja-JP")).toBe("ja-JP");
    expect(resolveFormatLocale("zh-CN")).toBe("zh-CN");
    expect(resolveFormatLocale("es-419")).toBe("es-419");
    expect(resolveFormatLocale("yue")).toBe("yue");
    expect(resolveFormatLocale("zh_TW")).toBe("zh-TW");
    expect(resolveFormatLocale("xx")).toBe("en");
    expect(resolveFormatLocale("pt")).toBe("pt");
    expect(resolveFormatLocale("pt-BR")).toBe("pt-BR");
  });

  it("selects plurals with the locale's own Intl rules", () => {
    // Bare `pt` reads with Intl's Brazilian rules (0 is `one`); no locale is overridden.
    const message = "{count, plural, one {# objetivo} other {# objetivos}}";
    expect(formatMessage(message, { count: 0 }, "pt")).toBe("0 objetivo");
    expect(formatMessage(message, { count: 1210 }, "pt")).toBe(
      `${new Intl.NumberFormat("pt").format(1210)} objetivos`
    );
    // The last-resort reducer (this message is unclosed) selects with the same rules.
    const unclosed = "{count, plural, one {# um} other {# outros}";
    expect(formatMessage(unclosed, { count: 0 }, "pt")).toBe("0 um");
  });
});

describe("createI18nFormatter", () => {
  it("looks a key up through the translator and formats it for the locale", () => {
    const messages: Record<string, string> = {
      "comic.count": comics,
      "legacy.count": "{count}件"
    };
    const translate = (key: string, fallback = key): string => messages[key] ?? fallback;

    expect(createI18nFormatter("en", translate)("comic.count", { count: 1 })).toBe("1 comic");
    expect(createI18nFormatter("ja-JP", translate)("legacy.count", { count: 3 })).toBe("3件");
    expect(
      createI18nFormatter("en", translate)("missing.count", { count: 1 }, "{count} things")
    ).toBe("1 things");
  });

  it("formats the English source message when the translation fails", () => {
    const french: Record<string, string> = {
      "comic.count": "{count, plural, one {# BD} other {jusqu'# BD}}"
    };
    const translate = (key: string, fallback = key): string => french[key] ?? fallback;

    expect(
      createI18nFormatter("fr", translate, { "comic.count": comics })("comic.count", { count: 2 })
    ).toBe("2 comics");
  });

  it("formats an untranslated key's English source with English plural rules", () => {
    const translate = (_key: string, fallback = _key): string => fallback;
    const source = { "ticket.count": "{count, plural, one {# ticket} other {# tickets}}" };
    const translateSource = (key: string): string =>
      source[key as keyof typeof source] ?? translate(key);

    expect(
      createI18nFormatter("zh-CN", translateSource, source)("ticket.count", { count: 1 })
    ).toBe("1 ticket");
  });

  it("keeps the locale's numbers in an untranslated key's English source", () => {
    const source = { "event.count": "{count, plural, one {# event} other {# events}}" };
    const translate = (key: string): string => source[key as keyof typeof source] ?? key;

    expect(createI18nFormatter("de", translate, source)("event.count", { count: 1200 })).toBe(
      "1.200 events"
    );
  });
});
