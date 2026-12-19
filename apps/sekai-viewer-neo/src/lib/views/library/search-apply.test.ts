import { describe, expect, it } from "vitest";
import { parseLibraryQuery } from "./library-query.js";
import { allSearch, applySearch } from "./search-apply.js";

const tab = (cat: string, q: string) =>
  applySearch(parseLibraryQuery(new URLSearchParams({ cat, q }))).query;

describe("applySearch", () => {
  it("turns names into the tab's filters and keeps the rest as text", () => {
    const cards = tab("cards", "miku 4★ cute cards");
    expect(cards.characters).toEqual([21]);
    expect(cards.rarity).toBe("rarity_4");
    expect(cards.attr).toBe("cute");
    expect(cards.q).toBe("");
    expect(tab("cards", "miku tell your world").q).toBe("tell your world");
  });

  it("takes a character as its unit on songs, and leaves attributes as text there", () => {
    const songs = tab("songs", "ena happy");
    expect(songs.unit).toBe("school_refusal");
    expect(songs.q).toBe("happy");
  });

  it("takes one character on costumes, and a family as text", () => {
    expect(tab("costumes", "mafuyu").characters).toEqual([18]);
    const family = tab("costumes", "hinomori");
    expect(family.characters).toEqual([]);
    expect(family.q).toBe("hinomori");
  });
});

describe("allSearch", () => {
  it("adds named characters and units to the tapped ones", () => {
    const search = allSearch(
      parseLibraryQuery(new URLSearchParams({ cat: "cards", c: "1", q: "miku leo/need" }))
    );
    expect(search.characters).toEqual([1, 21]);
    expect(search.units).toEqual(["light_sound", "piapro"]);
    expect(search.text("cards")).toBe("");
    expect(search.text("live")).toBe("miku leo/need");
  });
});
