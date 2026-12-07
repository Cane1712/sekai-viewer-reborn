import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  deleteOldKeys,
  migrateSharedKeys,
  pickSharedValue,
  RELEASE_GATE
} from "./migrate-shared-keys.mjs";

const OPEN = "shared.shell.openSidebar";
const HOUR = "shared.time.hour";
const sharedEnglish = { [HOUR]: "Hour", [OPEN]: "Open sidebar" };

let target = "";

const writeJson = async (relativePath: string, messages: Record<string, string>) => {
  const filePath = path.join(target, relativePath);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(messages, null, 2)}\n`);
};
const readJson = async (relativePath: string) =>
  JSON.parse(await readFile(path.join(target, relativePath), "utf8"));
const exists = (relativePath: string) =>
  access(path.join(target, relativePath)).then(
    () => true,
    () => false
  );

// One locale's old dictionaries: content-site at the locale root, the others in subdirectories.
const writeLocale = async (
  locale: string,
  {
    contentOpen,
    toolsOpen,
    contentHour,
    toolsHour
  }: { contentOpen?: string; toolsOpen?: string; contentHour?: string; toolsHour?: string }
) => {
  await writeJson(`${locale}/common.json`, {
    "aria.openSidebar": contentOpen ?? "Open navigation",
    "labels.timeUnit.hour": contentHour ?? "Hour",
    unrelated: `${locale} unrelated`
  });
  await writeJson(`${locale}/tools-site/common.json`, {
    "navigation.openSidebar": toolsOpen ?? "Open sidebar"
  });
  await writeJson(`${locale}/tools-site/tracker.json`, {
    "tracker.timeUnit.hour": toolsHour ?? "Hour"
  });
};

beforeEach(async () => {
  target = await mkdtemp(path.join(tmpdir(), "shared-migration-"));
  await mkdir(path.join(target, "scripts"));
  await writeLocale("en", {});
  await writeJson("en/shared/shared.json", sharedEnglish);
});

afterEach(async () => {
  await rm(target, { recursive: true, force: true });
});

describe("pickSharedValue", () => {
  const candidate = (id: string, value: string | undefined, english = "Hour") => ({
    id,
    value,
    english
  });

  it("takes the first translated candidate and reports differing translations", () => {
    expect(
      pickSharedValue({
        sharedEnglish: "Hour",
        candidates: [candidate("a", "Hour"), candidate("b", "Stunde"), candidate("c", "Std.")]
      })
    ).toMatchObject({ value: "Stunde", source: "candidate", winner: "b", conflict: true });
  });

  it("falls back to the shared English when nothing is translated", () => {
    expect(
      pickSharedValue({
        sharedEnglish: "Open sidebar",
        candidates: [
          candidate("a", "Open navigation", "Open navigation"),
          candidate("b", undefined)
        ]
      })
    ).toMatchObject({ value: "Open sidebar", source: "english", winner: null, conflict: false });
  });

  it("skips candidates whose placeholders differ from the shared English", () => {
    const result = pickSharedValue({
      sharedEnglish: "{count} hours",
      candidates: [
        candidate("a", "{n} heures", "{count} hours"),
        candidate("b", "{count} heures", "{count} hours")
      ]
    });

    expect(result).toMatchObject({ value: "{count} heures", winner: "b" });
    expect(result.rejected.map(({ id }: { id: string }) => id)).toEqual(["a"]);
  });

  it("keeps an existing translation and lets an override pick the winner", () => {
    const candidates = [candidate("a", "Heure"), candidate("b", "H")];
    expect(
      pickSharedValue({ sharedEnglish: "Hour", candidates, existing: "Heures" })
    ).toMatchObject({ value: "Heures", source: "existing" });
    expect(
      pickSharedValue({ sharedEnglish: "Hour", candidates, existing: "Heures", override: "b" })
    ).toMatchObject({ value: "H", source: "override", winner: "b" });
    expect(() => pickSharedValue({ sharedEnglish: "Hour", candidates, override: "z" })).toThrow(
      "Override z is not a usable candidate."
    );
  });
});

describe("migrateSharedKeys", () => {
  it("copies the winners into every locale but en, sorted, and keeps the old keys", async () => {
    await writeLocale("fr", {
      contentOpen: "Ouvrir la navigation",
      toolsOpen: "Ouvrir le panneau"
    });
    await writeLocale("de", { toolsHour: "Stunde" });

    const report = await migrateSharedKeys(target);

    expect(report.locales).toEqual(["de", "fr"]);
    expect(await readFile(path.join(target, "fr/shared/shared.json"), "utf8")).toBe(
      `${JSON.stringify({ [OPEN]: "Ouvrir le panneau", [HOUR]: "Hour" }, null, 2)}\n`
    );
    expect(await readJson("de/shared/shared.json")).toEqual({
      [HOUR]: "Stunde",
      [OPEN]: "Open sidebar"
    });
    expect(await readJson("fr/common.json")).toHaveProperty("aria.openSidebar");
    expect(await readJson("en/shared/shared.json")).toEqual(sharedEnglish);
    expect(await exists("scripts/shared/shared.json")).toBe(false);
    expect(report.results.filter(({ conflict }: { conflict: boolean }) => conflict)).toMatchObject([
      { locale: "fr", key: OPEN, winner: "tools-site/common:navigation.openSidebar" }
    ]);
  });

  it("applies overrides and writes nothing in a dry run", async () => {
    await writeLocale("fr", {
      contentOpen: "Ouvrir la navigation",
      toolsOpen: "Ouvrir le panneau"
    });
    const overrides = { fr: { [OPEN]: "content-site/common:aria.openSidebar" } };

    await migrateSharedKeys(target, { dryRun: true, overrides });
    expect(await exists("fr/shared/shared.json")).toBe(false);

    await migrateSharedKeys(target, { overrides });
    expect((await readJson("fr/shared/shared.json"))[OPEN]).toBe("Ouvrir la navigation");
  });

  it("writes nothing when any locale fails", async () => {
    await writeLocale("de", { toolsHour: "Stunde" });
    await writeLocale("fr", {});
    await writeFile(path.join(target, "fr/tools-site/tracker.json"), "{");

    await expect(migrateSharedKeys(target)).rejects.toThrow("fr/tools-site/tracker.json");
    expect(await exists("de/shared/shared.json")).toBe(false);

    await writeLocale("fr", {});
    await expect(
      migrateSharedKeys(target, { overrides: { fr: { [HOUR]: "tools-site/tracker:nope" } } })
    ).rejects.toThrow(`fr ${HOUR}: Override tools-site/tracker:nope is not a usable candidate.`);
    expect(await exists("de/shared/shared.json")).toBe(false);
  });

  it("needs en/shared/shared.json unless it is a dry run", async () => {
    await writeLocale("fr", {});
    await rm(path.join(target, "en/shared"), { recursive: true });

    await expect(migrateSharedKeys(target)).rejects.toThrow("Merge the source sync PR");
    const report = await migrateSharedKeys(target, { dryRun: true });
    expect(report.sharedEnglishFrom).toBe("viewer source");
    expect(report.results.length).toBeGreaterThan(2);
  });
});

describe("migrateSharedKeys re-runs", () => {
  it("is idempotent", async () => {
    await writeLocale("fr", {
      contentOpen: "Ouvrir la navigation",
      toolsOpen: "Ouvrir le panneau"
    });
    await migrateSharedKeys(target);
    const first = await readFile(path.join(target, "fr/shared/shared.json"), "utf8");

    const report = await migrateSharedKeys(target);

    expect(await readFile(path.join(target, "fr/shared/shared.json"), "utf8")).toBe(first);
    expect(report.results.filter(({ conflict }: { conflict: boolean }) => conflict)).toEqual([]);
  });

  it("keeps an existing shared translation over conflicting old values", async () => {
    await writeLocale("fr", {
      contentOpen: "Ouvrir la navigation",
      toolsOpen: "Ouvrir le panneau"
    });
    await writeJson("fr/shared/shared.json", { [OPEN]: "Afficher le menu", [HOUR]: "Hour" });

    const report = await migrateSharedKeys(target);

    expect((await readJson("fr/shared/shared.json"))[OPEN]).toBe("Afficher le menu");
    expect(report.results.find(({ key }: { key: string }) => key === OPEN)).toMatchObject({
      source: "existing",
      conflict: false
    });
  });

  it("warns about shared keys that en no longer has and ignores non-locale folders", async () => {
    await writeLocale("fr", {});
    await writeJson("fr/shared/shared.json", { "shared.gone": "Parti" });
    await writeJson("tests/shared/shared.json", {});

    const report = await migrateSharedKeys(target);

    expect(report.locales).toEqual(["fr"]);
    expect(report.warnings).toEqual([
      "fr/shared/shared.json has shared.gone, which en lacks; it is dropped."
    ]);
    expect(await readJson("fr/shared/shared.json")).not.toHaveProperty("shared.gone");
  });
});

describe("deleteOldKeys", () => {
  // The viewer source after rollout step 3, when no mapped key is left in it.
  const root = () => path.join(target, "no-viewer-source");

  it("refuses without --released, naming the release gate", async () => {
    await writeLocale("fr", {});
    await migrateSharedKeys(target);

    await expect(deleteOldKeys(target, { root: root() })).rejects.toThrow(
      `Refusing to delete old keys: ${RELEASE_GATE}`
    );
    expect(RELEASE_GATE).toContain("--released");
    expect(await readJson("en/common.json")).toHaveProperty("aria.openSidebar");
  });

  it("refuses while the viewer source still has a mapped key", async () => {
    await writeLocale("fr", {});
    await migrateSharedKeys(target);
    await writeJson("stale-viewer-source/tools-site/common.json", {
      "errorPage.homeAction": "Back to home"
    });

    await expect(
      deleteOldKeys(target, { released: true, root: path.join(target, "stale-viewer-source") })
    ).rejects.toThrow(
      "the viewer source still has these keys:\n  - tools-site/common:errorPage.homeAction"
    );
    // The real viewer source no longer has any mapped key.
    await expect(deleteOldKeys(target, { dryRun: true, released: true })).resolves.toMatchObject({
      locales: ["en", "fr"]
    });
    expect(await readJson("en/common.json")).toHaveProperty("aria.openSidebar");
  });

  it("refuses until every locale has the shared file, then removes the old keys everywhere", async () => {
    await writeLocale("fr", { toolsHour: "Heure" });

    await expect(deleteOldKeys(target, { released: true, root: root() })).rejects.toThrow(
      "shared/shared.json is missing or incomplete in:\n  - fr"
    );
    expect(await readJson("fr/tools-site/tracker.json")).toHaveProperty("tracker.timeUnit.hour");

    await migrateSharedKeys(target);
    expect(
      await deleteOldKeys(target, { dryRun: true, released: true, root: root() })
    ).toMatchObject({
      removed: 8
    });
    expect(await readJson("en/common.json")).toHaveProperty("aria.openSidebar");

    expect(await deleteOldKeys(target, { released: true, root: root() })).toEqual({
      locales: ["en", "fr"],
      removed: 8,
      files: 6,
      lost: 0
    });
    for (const locale of ["en", "fr"]) {
      expect(await readJson(`${locale}/common.json`)).toEqual({ unrelated: `${locale} unrelated` });
      expect(await readJson(`${locale}/tools-site/tracker.json`)).toEqual({});
    }
    expect(await readJson("fr/shared/shared.json")).toEqual({
      [OPEN]: "Open sidebar",
      [HOUR]: "Heure"
    });
  });

  it("refuses to drop a translation the shared file does not carry unless forced", async () => {
    await writeLocale("fr", { toolsHour: "Heure" });
    await writeJson("fr/shared/shared.json", { [HOUR]: "Hour", [OPEN]: "Open sidebar" });

    await expect(deleteOldKeys(target, { released: true, root: root() })).rejects.toThrow(
      `use --force to drop them):\n  - fr ${HOUR}: tools-site/tracker:tracker.timeUnit.hour "Heure"`
    );
    expect(await readJson("fr/tools-site/tracker.json")).toHaveProperty("tracker.timeUnit.hour");

    expect(
      await deleteOldKeys(target, { released: true, root: root(), force: true })
    ).toMatchObject({ lost: 1 });
    expect(await readJson("fr/tools-site/tracker.json")).toEqual({});
  });
});
