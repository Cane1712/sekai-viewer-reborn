import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  collectKeys,
  listContentSiteNamespaces,
  namespaceForFile
} from "./content-site-source.mjs";
import { findInvalidPluralMessages } from "./icu-plural.mjs";
import { findMissingSharedReferences } from "./shared-source.mjs";

const sourceDir = resolve(process.cwd(), "../../packages/i18n-source/content-site");
const routeNamespaces = [
  "character",
  "comic",
  "costume",
  "honor",
  "mission",
  "mysekai",
  "stamp",
  "unit"
];

describe("content-site i18n source namespaces", () => {
  it("checks and syncs every source dictionary", async () => {
    const sourceFiles = (await readdir(sourceDir)).filter((fileName) => fileName.endsWith(".json"));

    expect(await listContentSiteNamespaces()).toEqual(
      sourceFiles.map((fileName) => fileName.replace(/\.json$/, "")).sort()
    );
    expect(await listContentSiteNamespaces()).toEqual(expect.arrayContaining(routeNamespaces));
  });

  it("maps route and component files to their own namespace", () => {
    expect(namespaceForFile("src/routes/characters/[region]/+page.svelte")).toBe("character");
    expect(namespaceForFile("src/lib/components/honor/HonorCatalogue.svelte")).toBe("honor");
    expect(namespaceForFile("src/routes/missions/[region]/+page.svelte")).toBe("mission");
    expect(namespaceForFile("src/routes/mysekai/fixtures/[region]/+page.svelte")).toBe("mysekai");
    expect(namespaceForFile("src/lib/components/stamp/StampTile.svelte")).toBe("stamp");
    expect(namespaceForFile("src/routes/comics/[region]/+page.svelte")).toBe("comic");
    expect(namespaceForFile("src/lib/components/comic/ComicTile.svelte")).toBe("comic");
    expect(namespaceForFile("src/routes/costumes/[region]/+page.svelte")).toBe("costume");
    expect(namespaceForFile("src/routes/costume/[region]/[id]/+page.svelte")).toBe("costume");
    expect(namespaceForFile("src/lib/components/costume/CostumeTile.svelte")).toBe("costume");
    expect(namespaceForFile("src/routes/unit/[region]/[unit]/+page.svelte")).toBe("unit");
  });

  it("collects keys that only exist in each route namespace", async () => {
    const usedKeys = await collectKeys(await listContentSiteNamespaces());

    for (const namespace of routeNamespaces) {
      const sourceMessages = JSON.parse(
        await readFile(resolve(sourceDir, `${namespace}.json`), "utf8")
      );
      expect(
        [...usedKeys[namespace]].some((key) => key in sourceMessages),
        `${namespace} has no checked keys`
      ).toBe(true);
    }
    expect([...usedKeys.stamp]).toEqual(
      expect.arrayContaining(["stamp.previewDownload", "stamp.previewOpenInNewWindow"])
    );
  });

  it("collects keys passed to the formatted translator", async () => {
    const usedKeys = await collectKeys(await listContentSiteNamespaces());

    expect([...usedKeys.comic]).toContain("comic.count");
    expect([...usedKeys.honor]).toContain("honor.groupTotal");
    expect([...usedKeys["virtual-live"]]).toContain("virtualLiveSetlistItemCount");
  });

  it("collects shared catalogue keys apart from the app namespaces", async () => {
    const { shared, ...appKeys } = await collectKeys(await listContentSiteNamespaces());
    const sharedMessages = JSON.parse(
      await readFile(resolve(sourceDir, "../shared/shared.json"), "utf8")
    );

    expect([...shared]).toEqual(
      expect.arrayContaining([
        "shared.action.close",
        "shared.theme.auto",
        "shared.shell.home",
        // Held in helper maps rather than passed to a translator directly.
        "shared.game.eventType.cheerfulCarnival",
        "shared.game.eventType.worldLink",
        "shared.theme.*"
      ])
    );
    expect(findMissingSharedReferences(shared, sharedMessages)).toEqual([]);
    expect(
      Object.values(appKeys).flatMap((keys) => [...keys].filter((key) => key.startsWith("shared.")))
    ).toEqual([]);
  });

  it("accepts every ICU plural in the source dictionaries", async () => {
    for (const namespace of await listContentSiteNamespaces()) {
      const sourceMessages = JSON.parse(
        await readFile(resolve(sourceDir, `${namespace}.json`), "utf8")
      );
      expect(findInvalidPluralMessages(sourceMessages), namespace).toEqual([]);
    }
  });
});

describe("findInvalidPluralMessages", () => {
  it("accepts plain placeholders and well-formed plurals", () => {
    expect(
      findInvalidPluralMessages({
        plain: "{count} comics",
        page: "Page {page} of {total}",
        plural: "{count, plural, one {# comic} other {# comics}}",
        nested: "{count, plural, one {# goal} other {{name}: # goals}}"
      })
    ).toEqual([]);
  });

  it("reports a plural without an other branch or one that does not parse", () => {
    expect(
      findInvalidPluralMessages({
        noOther: "{count, plural, one {# comic}}",
        unclosed: "{count, plural, one {# comic} other {# comics}",
        fine: "{count, plural, other {# comics}}"
      }).map(({ key }) => key)
    ).toEqual(["noOther", "unclosed"]);
  });

  it("reports a select without an other branch", () => {
    expect(
      findInvalidPluralMessages({ select: "{kind, select, card {Card} music {Song}}" }).map(
        ({ key }) => key
      )
    ).toEqual(["select"]);
  });

  it("reports a plural branch that writes its own argument instead of #", () => {
    expect(
      findInvalidPluralMessages({
        placeholder: "{count, plural, one {# comic} other {{count} comics}}",
        nested: "{count, plural, one {# goal} other {{goals, plural, other {{count} of #}}}}"
      })
    ).toEqual([
      { key: "placeholder", reason: "plural branch uses {count} instead of #" },
      { key: "nested", reason: "plural branch uses {count} instead of #" }
    ]);
  });
});
