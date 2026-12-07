import { describe, expect, it } from "vitest";
import { messageArgumentNames } from "./icu-plural.mjs";
import {
  checkSharedCatalogue,
  loadAllowlist,
  loadSharedSource,
  loadSiteSources
} from "./shared-source.mjs";
import { formatOldKey, rewordedSharedKeys, sharedKeyMap } from "./shared-key-map.mjs";

const oldKey = (site: string, namespace: string, key: string) => ({ site, namespace, key });

const fixture = () => ({
  shared: { "shared.action.close": "Close", "shared.time.count": "{count} hours" },
  keyMap: {
    "shared.action.close": [oldKey("content-site", "common", "closeLabel")],
    "shared.time.count": [oldKey("tools-site", "tracker", "tracker.hours")]
  },
  allowlist: [] as { site: string; namespace: string; key: string; reason: string }[],
  sources: {
    "content-site": { common: { closeLabel: "Close", other: "Other" } },
    "tools-site": { tracker: { "tracker.hours": "{count} hours" } },
    "media-lab-site": { common: {} }
  } as Record<string, Record<string, Record<string, string>>>,
  reworded: [] as string[]
});

describe("shared key map", () => {
  it("matches shared.json and the current source with no errors", async () => {
    const shared = await loadSharedSource();
    const sources = await loadSiteSources();

    expect(Object.keys(sharedKeyMap).sort()).toEqual(Object.keys(shared).sort());
    const missing = Object.values(sharedKeyMap)
      .flat()
      .filter(({ site, namespace, key }) => sources[site]?.[namespace]?.[key] === undefined)
      .map(formatOldKey);
    expect(missing).toEqual([]);
    expect(
      checkSharedCatalogue({ shared, allowlist: await loadAllowlist(), sources }).errors
    ).toEqual([]);
  });

  it("maps every old key once", () => {
    const ids = Object.values(sharedKeyMap).flat().map(formatOldKey);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("puts the site whose English was kept first for the reworded keys", async () => {
    const shared = await loadSharedSource();
    const sources = await loadSiteSources();

    for (const key of rewordedSharedKeys.filter(
      (key) => key !== "shared.settings.interfaceLanguage"
    )) {
      const [first] = sharedKeyMap[key];
      expect(sources[first.site][first.namespace][first.key], key).toBe(shared[key]);
    }
    // No site has "Interface language" exactly; content-site's "Interface Language" is closest.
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
    input.sources["media-lab-site"].common["shared.action.close"] = "Close";

    expect(checkSharedCatalogue(input).errors).toEqual([
      'media-lab-site/common:shared.action.close uses the reserved "shared." prefix.'
    ]);
  });

  it("reports shared keys and map entries without a counterpart", () => {
    const input = fixture();
    input.shared = { ...input.shared, "shared.action.open": "Open" } as typeof input.shared;
    input.keyMap = {
      ...input.keyMap,
      "shared.action.gone": [oldKey("content-site", "common", "other")]
    } as typeof input.keyMap;

    expect(checkSharedCatalogue(input).errors).toEqual([
      "shared.action.open is in shared.json but has no old keys in shared-key-map.mjs.",
      "shared.action.gone is in shared-key-map.mjs but not in shared.json."
    ]);
  });

  it("reports mapped keys that are missing, mapped twice, or use other placeholders", () => {
    const input = fixture();
    input.keyMap["shared.action.close"].push(oldKey("content-site", "common", "missing"));
    input.keyMap["shared.time.count"].push(oldKey("content-site", "common", "closeLabel"));
    input.sources["tools-site"].tracker["tracker.hours"] = "{n} hours";

    expect(checkSharedCatalogue(input).errors).toEqual([
      "shared.action.close maps content-site/common:missing, which is not in the source.",
      "shared.time.count and tools-site/tracker:tracker.hours use different placeholders.",
      "content-site/common:closeLabel is mapped to both shared.action.close and shared.time.count.",
      "shared.time.count and content-site/common:closeLabel use different placeholders."
    ]);
  });

  it("requires the shared English unless the key is listed as reworded", () => {
    const input = fixture();
    input.sources["content-site"].common.closeLabel = "Close panel";

    expect(checkSharedCatalogue(input).errors).toEqual([
      "content-site/common:closeLabel has other English than shared.action.close; list the key as reworded or unmap it."
    ]);
    expect(checkSharedCatalogue({ ...input, reworded: ["shared.action.close"] }).errors).toEqual(
      []
    );
  });

  it("rejects a reworded key whose old keys all have the shared English", () => {
    expect(
      checkSharedCatalogue({ ...fixture(), reworded: ["shared.action.close"] }).errors
    ).toEqual(["shared.action.close is listed as reworded but every old key has its English."]);
  });

  it("compares placeholder names, not how often they appear", () => {
    const input = fixture();
    input.shared["shared.time.count"] = "{count, plural, one {# hour} other {# hours}}";
    input.sources["tools-site"].tracker["tracker.hours"] =
      "{count, plural, one {# hour} other {# hours}}";
    input.keyMap["shared.time.count"].push(oldKey("content-site", "common", "other"));
    input.sources["content-site"].common.other = "{count, plural, one {# hour} other {# hours}}";

    expect(checkSharedCatalogue({ ...input, reworded: [] }).errors).toEqual([]);
    expect(messageArgumentNames("{n, plural, one {{n} a} few {{n} b} other {{n} c}}")).toEqual([
      "n"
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

  it("warns about unmapped equal values unless allowlisted, and can make them errors", () => {
    const input = fixture();
    input.sources["tools-site"].tracker["tracker.close"] = "Close";
    const warning =
      'tools-site/tracker:tracker.close repeats the English of shared.action.close ("Close"). ' +
      "Map it in shared-key-map.mjs or list it in shared-allowlist.json.";

    expect(checkSharedCatalogue(input)).toEqual({ errors: [], warnings: [warning] });
    expect(checkSharedCatalogue({ ...input, equalValueIsError: true })).toEqual({
      errors: [warning],
      warnings: []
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
      { site: "tools-site", namespace: "tracker", key: "tracker.hours", reason: " " },
      { site: "tools-site", namespace: "tracker", key: "tracker.gone", reason: "Gone." }
    );

    expect(checkSharedCatalogue(input).errors).toEqual([
      "Allowlist entry tools-site/tracker:tracker.hours has no reason.",
      "Allowlist entry tools-site/tracker:tracker.gone is not in the source."
    ]);
  });
});
