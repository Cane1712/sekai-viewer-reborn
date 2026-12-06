import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { formatMessage } from "../../packages/i18n-runtime/src/format-message";
import { afterEach, describe, expect, it } from "vitest";
import { findInvalidPluralMessages } from "./icu-plural.mjs";
import { migrateNamespaceMessages, migrateTranslations } from "./migrate-plural-one-keys.mjs";

const missions = (total: string, one: string) => ({
  "mission.title": "Missions",
  "mission.totalCountOne": one,
  "mission.totalCount": total,
  "mission.page": "Page {page} of {total}"
});
const render = (message: string, count: number, locale: string): string =>
  formatMessage(message, { count }, locale);

let target = "";
afterEach(async () => {
  if (target) await rm(target, { recursive: true, force: true });
  target = "";
});

describe("migrateNamespaceMessages", () => {
  it("merges the singular into an ICU plural and removes the One key", () => {
    const { messages, changes } = migrateNamespaceMessages(
      "fr",
      "mission",
      missions("{count} missions", "1 mission")
    );

    expect(messages).toEqual({
      "mission.title": "Missions",
      "mission.totalCount": "{count, plural, one {# mission} other {# missions}}",
      "mission.page": "Page {page} of {total}"
    });
    expect(Object.keys(messages)).toEqual(["mission.title", "mission.totalCount", "mission.page"]);
    expect(changes).toEqual([{ key: "mission.totalCount", action: "plural" }]);
    expect(render(messages["mission.totalCount"], 1, "fr")).toBe("1 mission");
    expect(render(messages["mission.totalCount"], 3, "fr")).toBe("3 missions");
  });

  it("keeps the plural number grammar of languages with several forms", () => {
    const { messages } = migrateNamespaceMessages(
      "ru",
      "mission",
      missions("Заданий: {count}", "1 задание")
    );

    expect(render(messages["mission.totalCount"], 1, "ru")).toBe("1 задание");
    expect(render(messages["mission.totalCount"], 21, "ru")).toBe("21 задание");
    expect(render(messages["mission.totalCount"], 5, "ru")).toBe("Заданий: 5");
  });

  it("uses =1 when the singular has no number to substitute", () => {
    const { messages, changes } = migrateNamespaceMessages(
      "ar",
      "mission",
      missions("المهام: {count}", "مهمة واحدة")
    );

    expect(messages["mission.totalCount"]).toBe(
      "{count, plural, =1 {مهمة واحدة} other {المهام: #}}"
    );
    expect(changes).toEqual([
      { key: "mission.totalCount", action: "plural", noNumber: "مهمة واحدة" }
    ]);
  });

  it("keeps the plain text for languages with only an other form or identical texts", () => {
    expect(
      migrateNamespaceMessages(
        "ja",
        "mission",
        missions("全{count}件のミッション", "全1件のミッション")
      ).messages
    ).toEqual({
      "mission.title": "Missions",
      "mission.totalCount": "全{count}件のミッション",
      "mission.page": "Page {page} of {total}"
    });
    const identical = migrateNamespaceMessages(
      "tr",
      "mission",
      missions("{count} görev", "1 görev")
    );
    expect(identical.messages["mission.totalCount"]).toBe("{count} görev");
    expect(identical.messages).not.toHaveProperty("mission.totalCountOne");
    expect(identical.changes).toEqual([
      { key: "mission.totalCount", action: "kept-plain-identical" }
    ]);
  });

  it("escapes apostrophes and literal # so the plural parses", () => {
    const { messages } = migrateNamespaceMessages(
      "fr",
      "mission",
      missions("jusqu'{count} missions #", "l'1 mission")
    );

    expect(findInvalidPluralMessages(messages)).toEqual([]);
    expect(render(messages["mission.totalCount"], 1, "fr")).toBe("l'1 mission");
    expect(render(messages["mission.totalCount"], 3, "fr")).toBe("jusqu'3 missions #");
  });

  it.each([
    ["a trailing apostrophe", "{count} missions'", "1 mission'", "1 mission'", "3 missions'"],
    ["#'s", "{count} #'s", "1 #'s mission", "1 #'s mission", "3 #'s"],
    [
      "markup",
      "{count} <b>missions</b>",
      "1 <b>mission</b>",
      "1 <b>mission</b>",
      "3 <b>missions</b>"
    ],
    [
      "other placeholders",
      "{count} missions in {region}",
      "1 mission in {region}",
      "1 mission in JP",
      "3 missions in JP"
    ]
  ])("renders %s back to the original text", (_label, total, one, singular, plural) => {
    const { messages } = migrateNamespaceMessages("fr", "mission", missions(total, one));
    const message = messages["mission.totalCount"];

    expect(findInvalidPluralMessages(messages)).toEqual([]);
    expect(formatMessage(message, { count: 1, region: "JP" }, "fr")).toBe(singular);
    expect(formatMessage(message, { count: 3, region: "JP" }, "fr")).toBe(plural);
  });

  it("writes nothing when a later locale fails", async () => {
    target = await mkdtemp(path.join(tmpdir(), "plural-migration-"));
    await mkdir(path.join(target, "de"));
    await mkdir(path.join(target, "fr"));
    const valid = `${JSON.stringify(missions("{count} Missionen", "1 Mission"), null, 2)}\n`;
    await writeFile(path.join(target, "de", "mission.json"), valid);
    await writeFile(path.join(target, "fr", "mission.json"), "{");

    await expect(migrateTranslations(target)).rejects.toThrow();
    expect(await readFile(path.join(target, "de", "mission.json"), "utf8")).toBe(valid);
  });

  it("is idempotent", () => {
    const first = migrateNamespaceMessages(
      "fr",
      "mission",
      missions("{count} missions", "1 mission")
    );
    const second = migrateNamespaceMessages("fr", "mission", first.messages);

    expect(second.messages).toEqual(first.messages);
    expect(second.changes).toEqual([]);
  });
});

describe("migrateTranslations", () => {
  it("writes each locale unless it is a dry run", async () => {
    target = await mkdtemp(path.join(tmpdir(), "plural-migration-"));
    await mkdir(path.join(target, "fr"));
    const filePath = path.join(target, "fr", "mission.json");
    const original = `${JSON.stringify(missions("{count} missions", "1 mission"), null, 2)}\n`;
    await writeFile(filePath, original);

    const dryRun = await migrateTranslations(target, { dryRun: true });
    expect(dryRun).toEqual([
      { locale: "fr", changes: [{ key: "mission.totalCount", action: "plural" }] }
    ]);
    expect(await readFile(filePath, "utf8")).toBe(original);

    await migrateTranslations(target);
    expect(JSON.parse(await readFile(filePath, "utf8"))).toEqual({
      "mission.title": "Missions",
      "mission.totalCount": "{count, plural, one {# mission} other {# missions}}",
      "mission.page": "Page {page} of {total}"
    });
    expect(await migrateTranslations(target)).toEqual([]);
  });
});
