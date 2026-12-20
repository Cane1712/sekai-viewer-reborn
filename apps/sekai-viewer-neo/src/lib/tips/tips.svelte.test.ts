// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env", () => ({ browser: true }));

const fresh = async () => {
  vi.resetModules();
  return import("./tips.svelte.js");
};

beforeEach(() => localStorage.clear());

describe("tips", () => {
  it("shows a tip until it is dismissed, and remembers that", async () => {
    const { tips, TIPS_STORAGE_KEY } = await fresh();
    expect(tips.shows("clears")).toBe(true);
    tips.dismiss("clears");
    tips.dismiss("clears");
    expect(tips.shows("clears")).toBe(false);
    expect(JSON.parse(localStorage.getItem(TIPS_STORAGE_KEY) ?? "")).toEqual(["clears"]);
    const again = await fresh();
    expect(again.tips.shows("clears")).toBe(false);
  });

  it("treats unreadable storage as nothing seen", async () => {
    localStorage.setItem("neo_tips_seen", "{not json");
    expect((await fresh()).tips.shows("clears")).toBe(true);
    localStorage.setItem("neo_tips_seen", JSON.stringify({ clears: true }));
    expect((await fresh()).tips.shows("clears")).toBe(true);
  });

  it("keeps the tip gone for the visit when storage refuses the write", async () => {
    const { tips } = await fresh();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    tips.dismiss("clears");
    expect(tips.shows("clears")).toBe(false);
    vi.restoreAllMocks();
  });
});
