import { describe, expect, it } from "vitest";
import {
  buildActiveFilterChips,
  getActiveFilterCount,
  getChipFocusTargetKey,
  ignoreUnhandledFilterGroup,
  removeCardUnitFilter,
  withoutValue
} from "./active-filter-bar";

describe("buildActiveFilterChips", () => {
  it("builds chips in spec order, with text, toggle, and per-value chips", () => {
    const chips = buildActiveFilterChips([
      { kind: "text", group: "name", label: "Name", value: "  miku " },
      {
        kind: "values",
        group: "unit",
        values: ["piapro", "light_sound"],
        label: (value) => value.toUpperCase(),
        icon: (value) => ({ kind: "unit", unit: value })
      },
      { kind: "toggle", group: "regionLimited", label: "Exclusive", active: true }
    ]);

    expect(chips).toEqual([
      { key: "name:miku", group: "name", value: "miku", label: "Name: miku" },
      {
        key: "unit:piapro",
        group: "unit",
        value: "piapro",
        label: "PIAPRO",
        icon: { kind: "unit", unit: "piapro" }
      },
      {
        key: "unit:light_sound",
        group: "unit",
        value: "light_sound",
        label: "LIGHT_SOUND",
        icon: { kind: "unit", unit: "light_sound" }
      },
      { key: "regionLimited:true", group: "regionLimited", value: "true", label: "Exclusive" }
    ]);
  });

  it("leaves out empty text, switches that are off, and empty or repeated values", () => {
    const chips = buildActiveFilterChips([
      { kind: "text", group: "name", label: "Name", value: "   " },
      { kind: "toggle", group: "ongoing", label: "Ongoing", active: false },
      { kind: "values", group: "type", values: ["", "a", "a"], label: (value) => value }
    ]);

    expect(chips.map((chip) => chip.key)).toEqual(["type:a"]);
  });

  it("keeps a toggle's icon and a value without an icon", () => {
    const [toggle, value] = buildActiveFilterChips([
      {
        kind: "toggle",
        group: "ongoing",
        label: "Ongoing",
        active: true,
        icon: { kind: "icon", icon: "mdi:play" }
      },
      { kind: "values", group: "tag", values: ["other"], label: (v) => v, icon: () => undefined }
    ]);

    expect(toggle?.icon).toEqual({ kind: "icon", icon: "mdi:play" });
    expect(value).not.toHaveProperty("icon");
  });
});

describe("getChipFocusTargetKey", () => {
  it("prefers the next surviving chip, then the previous one", () => {
    expect(getChipFocusTargetKey(["a", "b", "c"], "a", ["b", "c"])).toBe("b");
    expect(getChipFocusTargetKey(["a", "b", "c"], "b", ["a", "c"])).toBe("c");
    expect(getChipFocusTargetKey(["a", "b", "c"], "c", ["a", "b"])).toBe("b");
  });

  it("skips chips that went with the removed one", () => {
    // Virtual Singer takes its support unit with it; focus goes on to the character.
    expect(
      getChipFocusTargetKey(["unit:piapro", "supportUnit:none", "character:21"], "unit:piapro", [
        "character:21"
      ])
    ).toBe("character:21");
    expect(getChipFocusTargetKey(["a", "b", "c"], "b", ["a"])).toBe("a");
  });

  it("returns null when no chip is left or the key is unknown", () => {
    expect(getChipFocusTargetKey(["a"], "a", [])).toBeNull();
    expect(getChipFocusTargetKey(["a"], "x", ["a"])).toBeNull();
  });
});

describe("ignoreUnhandledFilterGroup", () => {
  it("does nothing at run time", () => {
    expect(() => ignoreUnhandledFilterGroup("x" as never)).not.toThrow();
  });
});

describe("withoutValue", () => {
  it("removes every copy of the value", () => {
    expect(withoutValue(["a", "b", "a"], "a")).toEqual(["b"]);
  });
});

describe("removeCardUnitFilter", () => {
  it("drops the support units with Virtual Singer", () => {
    expect(removeCardUnitFilter(["piapro", "idol"], ["light_sound"], "piapro")).toEqual({
      unit: ["idol"],
      supportUnit: []
    });
  });

  it("keeps the support units while Virtual Singer stays selected", () => {
    expect(removeCardUnitFilter(["piapro", "idol"], ["light_sound"], "idol")).toEqual({
      unit: ["piapro"],
      supportUnit: ["light_sound"]
    });
  });
});

describe("getActiveFilterCount", () => {
  const format = (count: number): string => `${count} songs`;
  const loaded = (n: number): number[] => Array.from({ length: n }, (_, index) => index);

  it("is pending while the list loads", () => {
    expect(
      getActiveFilterCount({
        loading: true,
        total: 27,
        items: [],
        visibleItems: [],
        hasNext: false,
        format
      })
    ).toEqual({ label: null, pending: true });
  });

  it("is the total when nothing loaded is hidden", () => {
    const items = loaded(24);
    expect(
      getActiveFilterCount({
        loading: false,
        total: 27,
        items,
        visibleItems: items,
        hasNext: true,
        format
      })
    ).toEqual({ label: "27 songs", pending: false });
  });

  it("is left out without a total", () => {
    const items = loaded(3);
    expect(
      getActiveFilterCount({
        loading: false,
        total: null,
        items,
        visibleItems: items,
        hasNext: false,
        format
      })
    ).toEqual({ label: null, pending: false });
  });

  it("is left out while hidden spoilers make the total too large and more pages remain", () => {
    expect(
      getActiveFilterCount({
        loading: false,
        total: 27,
        items: loaded(24),
        visibleItems: loaded(22),
        hasNext: true,
        format
      })
    ).toEqual({ label: null, pending: false });
  });

  it("counts the visible results once every page has loaded", () => {
    expect(
      getActiveFilterCount({
        loading: false,
        total: 27,
        items: loaded(27),
        visibleItems: loaded(25),
        hasNext: false,
        format
      })
    ).toEqual({ label: "25 songs", pending: false });
  });
});
