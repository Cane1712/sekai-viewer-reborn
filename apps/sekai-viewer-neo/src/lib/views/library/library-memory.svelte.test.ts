// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "neo_library_tabs";

const fresh = async () => {
  vi.resetModules();
  return await import("./library-memory.svelte.js");
};

const params = (search: string): URLSearchParams => new URLSearchParams(search);

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("library memory for this visit", () => {
  it("is empty until the first visit is recorded", async () => {
    sessionStorage.setItem(KEY, JSON.stringify({ shared: { q: "miku" }, tabs: {} }));
    const { libraryMemory } = await fresh();
    expect(libraryMemory().shared.q).toBe("");
    expect(libraryMemory().tabs).toEqual({});
  });

  it("records a visit and saves it for a reload", async () => {
    const { libraryMemory, recordLibraryVisit } = await fresh();
    recordLibraryVisit(params("cat=cards&c=17,20&attr=cute&rarity=rarity_4"));
    expect(libraryMemory().shared).toEqual({
      characters: [17, 20],
      attr: "cute",
      unit: null,
      q: ""
    });
    expect(libraryMemory().tabs).toEqual({ cards: "rarity=rarity_4" });
    expect(JSON.parse(sessionStorage.getItem(KEY) ?? "null")).toEqual(libraryMemory());
  });

  it("picks up what an earlier page load saved, then builds on it", async () => {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        shared: { characters: [5, "x", 1.5, 9], attr: "cool", unit: 3, q: "rin" },
        tabs: { songs: "sort=name", events: 7 }
      })
    );
    const { libraryMemory, recordLibraryVisit } = await fresh();
    recordLibraryVisit(params("cat=gacha"));
    expect(libraryMemory().shared).toEqual({
      characters: [5, 9],
      attr: "cool",
      unit: null,
      q: "rin"
    });
    expect(libraryMemory().tabs).toEqual({ songs: "sort=name", gacha: "" });
  });

  it("starts empty when the saved text is unusable", async () => {
    for (const saved of ["{broken", "null", '"text"']) {
      sessionStorage.setItem(KEY, saved);
      const { libraryMemory, recordLibraryVisit } = await fresh();
      recordLibraryVisit(params("cat=songs"));
      expect(libraryMemory().shared).toEqual({ characters: [], attr: null, unit: null, q: "" });
      expect(libraryMemory().tabs).toEqual({ songs: "" });
    }
  });

  it("tolerates saved data without shared or tabs", async () => {
    sessionStorage.setItem(KEY, JSON.stringify({}));
    const { libraryMemory, recordLibraryVisit } = await fresh();
    recordLibraryVisit(params(""));
    expect(libraryMemory().shared.characters).toEqual([]);
    expect(libraryMemory().tabs).toEqual({ all: "" });
  });

  it("does not write again when a visit changes nothing", async () => {
    const { recordLibraryVisit } = await fresh();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    recordLibraryVisit(params("cat=songs&sort=name"));
    recordLibraryVisit(params("cat=songs&sort=name"));
    expect(setItem).toHaveBeenCalledTimes(1);
    recordLibraryVisit(params("cat=songs&sort=bpm"));
    expect(setItem).toHaveBeenCalledTimes(2);
  });

  it("keeps the memory for the page's life when storage refuses it", async () => {
    const { libraryMemory, recordLibraryVisit } = await fresh();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    recordLibraryVisit(params("cat=songs&sort=name"));
    expect(libraryMemory().tabs).toEqual({ songs: "sort=name" });
  });
});

describe("library memory on the server", () => {
  it("starts empty where there is no window", async () => {
    const { libraryMemory, recordLibraryVisit } = await fresh();
    vi.stubGlobal("window", undefined);
    try {
      recordLibraryVisit(params("cat=songs"));
      expect(libraryMemory().tabs).toEqual({ songs: "" });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
