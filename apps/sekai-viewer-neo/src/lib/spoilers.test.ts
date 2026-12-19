import { describe, expect, it } from "vitest";
import {
  checksJpFirst,
  eventUnreleased,
  isJpFirst,
  isUnreleased,
  jpFirstTarget
} from "./spoilers.js";

describe("spoilers", () => {
  const now = 1_000;

  it("calls cards, songs and costumes not out while their release is ahead", () => {
    expect(isUnreleased({ releaseAt: 2_000 }, now)).toBe(true);
    expect(isUnreleased({ publishedAt: 3_000 }, now)).toBe(true);
    expect(isUnreleased({ releaseAt: 500 }, now)).toBe(false);
    expect(isUnreleased({ releaseAt: 1_000 }, now)).toBe(false);
    expect(isUnreleased({ startAt: 2_000 }, now)).toBe(false);
    expect(isUnreleased({ releaseAt: null }, now)).toBe(false);
    expect(isUnreleased(null, now)).toBe(false);
  });

  it("treats an event as out from its start", () => {
    expect(eventUnreleased({ startAt: 2_000 }, now)).toBe(true);
    expect(eventUnreleased({ startAt: 900 }, now)).toBe(false);
    expect(eventUnreleased({ startAt: null }, now)).toBe(false);
  });

  it("finds the card, event or song of a JP page", () => {
    expect(jpFirstTarget("/card/jp/1501")).toEqual({ kind: "card", id: 1501 });
    expect(jpFirstTarget("/event/jp/228")).toEqual({ kind: "event", id: 228 });
    expect(jpFirstTarget("/music/jp/797/")).toEqual({ kind: "music", id: 797 });
    expect(jpFirstTarget("/story/jp/event/228-3")).toEqual({ kind: "event", id: 228 });
    expect(jpFirstTarget("/story/jp/card/1501-1")).toEqual({ kind: "card", id: 1501 });
    expect(jpFirstTarget("/card/tw/1501")).toBeNull();
    expect(jpFirstTarget("/gacha/jp/4000")).toBeNull();
    expect(jpFirstTarget("/story/jp/unit/3-1")).toBeNull();
  });

  it("checks JP pages only on another server while unreleased content is hidden", () => {
    const target = { kind: "card", id: 1 } as const;
    expect(checksJpFirst(target, "tw", true)).toBe(true);
    expect(checksJpFirst(target, "jp", true)).toBe(false);
    expect(checksJpFirst(target, "tw", false)).toBe(false);
    expect(checksJpFirst(null, "tw", true)).toBe(false);
  });

  it("calls content Japan-first until it is out on the chosen server", () => {
    expect(isJpFirst(null, now)).toBe(true);
    expect(isJpFirst(2_000, now)).toBe(true);
    expect(isJpFirst(500, now)).toBe(false);
  });
});
