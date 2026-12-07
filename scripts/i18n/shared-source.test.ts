import { describe, expect, it } from "vitest";
import {
  checkSharedCatalogue,
  collectSharedKeyReferences,
  EQUAL_VALUE_IS_ERROR,
  findMissingSharedReferences,
  loadAllowlist,
  loadSharedSource,
  loadSiteSources
} from "./shared-source.mjs";
import { formatOldKey, rewordedSharedKeys, sharedKeyMap } from "./shared-key-map.mjs";

const oldKey = (site: string, namespace: string, key: string) => ({ site, namespace, key });

// The mapped old keys are gone from the source; `other` is an unrelated app string.
const fixture = () => ({
  shared: { "shared.action.close": "Close", "shared.time.count": "{count} hours" },
  keyMap: {
    "shared.action.close": [oldKey("content-site", "common", "closeLabel")],
    "shared.time.count": [oldKey("tools-site", "tracker", "tracker.hours")]
  },
  allowlist: [] as { site: string; namespace: string; key: string; reason: string }[],
  sources: {
    "content-site": { common: { other: "Other" } },
    "tools-site": { tracker: { "tracker.rank": "Rank" } },
    "media-lab-site": { common: {} }
  } as Record<string, Record<string, Record<string, string>>>
});

describe("shared key map", () => {
  it("matches shared.json, and no mapped old key is left in the current source", async () => {
    const shared = await loadSharedSource();
    const sources = await loadSiteSources();

    expect(Object.keys(sharedKeyMap).sort()).toEqual(Object.keys(shared).sort());
    const stillInSource = Object.values(sharedKeyMap)
      .flat()
      .filter(({ site, namespace, key }) => sources[site]?.[namespace]?.[key] !== undefined)
      .map(formatOldKey);
    expect(stillInSource).toEqual([]);
    expect(checkSharedCatalogue({ shared, allowlist: await loadAllowlist(), sources })).toEqual({
      errors: [],
      warnings: []
    });
  });

  it("maps every old key once", () => {
    const ids = Object.values(sharedKeyMap).flat().map(formatOldKey);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("records the reworded keys, content-site first for the interface language", async () => {
    const shared = await loadSharedSource();

    expect(rewordedSharedKeys.filter((key) => !(key in shared))).toEqual([]);
    // No site had "Interface language" exactly; content-site's "Interface Language" was closest.
    expect(sharedKeyMap["shared.settings.interfaceLanguage"][0].site).toBe("content-site");
  });

  it("puts the tracker's duration form first for time units", () => {
    for (const key of ["shared.time.hour", "shared.time.minute"]) {
      expect(formatOldKey(sharedKeyMap[key][0])).toMatch(/^tools-site\/tracker:/);
    }
  });
});

describe("checkSharedCatalogue", () => {
  it("passes a consistent catalogue", () => {
    expect(checkSharedCatalogue(fixture())).toEqual({ errors: [], warnings: [] });
  });

  it("rejects app keys with the shared prefix", () => {
    const input = fixture();
    input.sources["media-lab-site"].common["shared.action.close"] = "Shut";

    expect(checkSharedCatalogue(input).errors).toEqual([
      'media-lab-site/common:shared.action.close uses the reserved "shared." prefix.'
    ]);
  });

  it("reports shared keys and map entries without a counterpart", () => {
    const input = fixture();
    input.shared = { ...input.shared, "shared.action.open": "Open" } as typeof input.shared;
    input.keyMap = {
      ...input.keyMap,
      "shared.action.gone": [oldKey("content-site", "common", "goneLabel")]
    } as typeof input.keyMap;

    expect(checkSharedCatalogue(input).errors).toEqual([
      "shared.action.open is in shared.json but not in shared-key-map.mjs.",
      "shared.action.gone is in shared-key-map.mjs but not in shared.json."
    ]);
  });

  it("accepts a shared key added after the migration with no old keys", () => {
    const input = fixture();
    input.shared = { ...input.shared, "shared.action.open": "Open" } as typeof input.shared;
    input.keyMap = { ...input.keyMap, "shared.action.open": [] } as typeof input.keyMap;

    expect(checkSharedCatalogue(input).errors).toEqual([]);
  });

  it("reports mapped keys that are still in the source or mapped twice", () => {
    const input = fixture();
    input.keyMap["shared.time.count"].push(oldKey("content-site", "common", "closeLabel"));
    input.sources["tools-site"].tracker["tracker.hours"] = "{count} hours";

    expect(checkSharedCatalogue(input).errors).toEqual([
      "tools-site/tracker:tracker.hours is mapped to shared.time.count but still in the source; use shared.time.count.",
      "content-site/common:closeLabel is mapped to both shared.action.close and shared.time.count."
    ]);
  });

  it("rejects invalid ICU and keys without the prefix in shared.json", () => {
    const input = fixture();
    input.shared = {
      ...input.shared,
      "shared.time.count": "{count, plural, one {# hour}}"
    };
    input.shared = { ...input.shared, close: "Close" } as typeof input.shared;

    const { errors } = checkSharedCatalogue(input);
    expect(errors).toContain('close in shared.json must start with "shared.".');
    expect(errors).toContain("shared.time.count in shared.json is not a valid ICU message.");
    expect(errors.some((error) => error.startsWith("Invalid ICU plural messages"))).toBe(true);
  });

  it("rejects unmapped equal values unless allowlisted, and can make them warnings", () => {
    const input = fixture();
    input.sources["tools-site"].tracker["tracker.close"] = "Close";
    const duplicate =
      'tools-site/tracker:tracker.close repeats the English of shared.action.close ("Close"). ' +
      "Map it in shared-key-map.mjs or list it in shared-allowlist.json.";

    expect(EQUAL_VALUE_IS_ERROR).toBe(true);
    expect(checkSharedCatalogue(input)).toEqual({ errors: [duplicate], warnings: [] });
    expect(checkSharedCatalogue({ ...input, equalValueIsError: false })).toEqual({
      errors: [],
      warnings: [duplicate]
    });

    input.allowlist.push({
      site: "tools-site",
      namespace: "tracker",
      key: "tracker.close",
      reason: "Different meaning."
    });
    expect(checkSharedCatalogue(input)).toEqual({ errors: [], warnings: [] });
  });

  it("rejects allowlist entries without a reason or source key", () => {
    const input = fixture();
    input.allowlist.push(
      { site: "tools-site", namespace: "tracker", key: "tracker.rank", reason: " " },
      { site: "tools-site", namespace: "tracker", key: "tracker.gone", reason: "Gone." }
    );

    expect(checkSharedCatalogue(input).errors).toEqual([
      "Allowlist entry tools-site/tracker:tracker.rank has no reason.",
      "Allowlist entry tools-site/tracker:tracker.gone is not in the source."
    ]);
  });
});

describe("shared key references in app code", () => {
  const shared = { "shared.game.rarity": "Rarity", "shared.theme.dark": "Dark" };

  it("finds a typo'd key held in a helper map, and template prefixes no key has", () => {
    const references = collectSharedKeyReferences(
      [
        'const titleKeys = { rarity: "shared.game.rarty" };',
        "const ok = label('shared.game.rarity');",
        "const mode = translate(`shared.theme.${mode}`);",
        "const gone = translate(`shared.palette.${name}`);"
      ].join("\n"),
      new Set<string>()
    );

    expect([...references].sort()).toEqual([
      "shared.game.rarity",
      "shared.game.rarty",
      "shared.palette.*",
      "shared.theme.*"
    ]);
    expect(findMissingSharedReferences(references, shared)).toEqual([
      "shared.game.rarty",
      "shared.palette.*"
    ]);
  });

  it("ignores paths and strings that are not shared keys", () => {
    const references = collectSharedKeyReferences(
      'import messages from "@platform/i18n-source/shared/shared.json"; const a = "shared";',
      new Set<string>()
    );

    expect([...references]).toEqual([]);
  });
});
