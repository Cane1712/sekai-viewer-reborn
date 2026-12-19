import { describe, expect, it } from "vitest";
import { eventDays, isOngoing } from "./event-time.js";
import {
  allSectionHref,
  libraryHref,
  libraryParams,
  librarySearchHref,
  moreHref,
  parseAllQuery,
  parseCharacters,
  parseLibraryQuery,
  parseLibraryTab
} from "./library-query.js";

const parse = (search: string) => parseLibraryQuery(new URLSearchParams(search));

describe("library query", () => {
  it("defaults to newest cards", () => {
    const query = parse("");
    expect(query.cat).toBe("cards");
    expect(query.sort).toMatchObject({ key: "releaseAt", order: "desc" });
    expect(libraryParams(query).toString()).toBe("cat=cards");
  });

  it("keeps only the filters a category has", () => {
    const query = parse("cat=songs&unit=street&rarity=rarity_4&c=20&attr=cute&q=x");
    expect(query).toMatchObject({ cat: "songs", unit: "street", rarity: null, attr: null, q: "x" });
    expect(query.characters).toEqual([]);
    expect(parse("cat=events&type=world_bloom").type).toBe("world_bloom");
    expect(parse("cat=events&type=nope").type).toBeNull();
    expect(parse("cat=gacha&ongoing=1").ongoing).toBe(true);
    expect(parse("cat=honors&q=x").q).toBe("");
    expect(parse("cat=costumes&q=x").q).toBe("x");
  });

  it("accepts only sorts the API supports", () => {
    expect(parse("cat=cards&sort=prefix&order=asc").sort).toMatchObject({ key: "prefix" });
    expect(parse("cat=cards&sort=power&order=desc").sort).toMatchObject({ key: "releaseAt" });
    expect(parse("cat=comics").sort).toBeNull();
  });

  it("writes non-default values back and pages through the endpoint", () => {
    const query = parse("cat=cards&sort=releaseAt&order=asc&c=20,20,99&rarity=rarity_4");
    expect(query.characters).toEqual([20]);
    expect(libraryParams(query).toString()).toBe(
      "cat=cards&sort=releaseAt&order=asc&c=20&rarity=rarity_4"
    );
    expect(moreHref(query, 2, "jp")).toBe(
      "/library/more?cat=cards&sort=releaseAt&order=asc&c=20&rarity=rarity_4&page=2&region=jp"
    );
  });

  it("reads character lists", () => {
    expect(parseCharacters("17,20,x,0,27,17")).toEqual([17, 20]);
    expect(parseCharacters(null)).toEqual([]);
  });
});

describe("library tabs", () => {
  const params = (search: string) => new URLSearchParams(search);
  const none = parseAllQuery(params(""));

  it("shows All without a category", () => {
    expect(parseLibraryTab(params(""))).toBe("all");
    expect(parseLibraryTab(params("cat=nope&q=x"))).toBe("all");
    expect(parseLibraryTab(params("cat=songs"))).toBe("songs");
  });

  it("reads All's conditions as a card query without units or sorting", () => {
    const query = parseAllQuery(params("c=17,20&attr=cute&rarity=rarity_4&unit=street&q=ミク"));
    expect(query).toMatchObject({ cat: "cards", unit: null, attr: "cute", q: "ミク" });
    expect(query.characters).toEqual([17, 20]);
  });

  it("writes All as the bare page, with only its own conditions", () => {
    expect(libraryHref("all", { ...none, q: "  " })).toBe("/library");
    expect(
      libraryHref("all", {
        ...none,
        characters: [17, 20],
        attr: "cute",
        rarity: "rarity_4",
        q: " ミク "
      })
    ).toBe(`/library?c=17%2C20&attr=cute&q=${encodeURIComponent("ミク")}`);
    expect(libraryHref("songs", { ...parse("cat=songs&unit=street"), q: "x" })).toBe(
      "/library?cat=songs&unit=street&q=x"
    );
  });

  it("leads each All section to its category with the conditions it takes", () => {
    const all = parseAllQuery(params("c=17&attr=cute&rarity=rarity_4&q=x"));
    expect(allSectionHref("cards", all)).toBe(
      "/library?cat=cards&c=17&rarity=rarity_4&attr=cute&q=x"
    );
    expect(allSectionHref("songs", all)).toBe("/library?cat=songs&unit=school_refusal&q=x");
    expect(allSectionHref("costumes", all)).toBe("/library?cat=costumes&c=17&q=x");
    expect(allSectionHref("gacha", all)).toBe("/library?cat=gacha");
    const two = parseAllQuery(params("c=1,20"));
    expect(allSectionHref("events", two)).toBe("/library?cat=events");
    expect(allSectionHref("stamps", two)).toBe("/library?cat=stamps");
    expect(allSectionHref("cards", two)).toBe("/library?cat=cards&c=1%2C20");
  });

  it("searches the tab in view, and All from elsewhere or where the API cannot search", () => {
    const at = (path: string) => new URL(path, "https://example.test");
    expect(librarySearchHref("x", at("/me"))).toBe("/library?q=x");
    expect(librarySearchHref("x", null)).toBe("/library?q=x");
    expect(librarySearchHref("x", at("/library?c=17&q=old"))).toBe("/library?c=17&q=x");
    expect(librarySearchHref("x", at("/library?cat=songs&unit=street"))).toBe(
      "/library?cat=songs&unit=street&q=x"
    );
    expect(librarySearchHref("x", at("/library?cat=gacha&ongoing=1"))).toBe("/library?q=x");
    expect(librarySearchHref("", at("/library?cat=songs&q=old"))).toBe("/library?cat=songs");
  });
});

describe("librarySearchHref by named category", () => {
  const at = (path: string) => new URL(path, "https://example.test");

  it("opens the category a search names, with the text kept where the API can search", () => {
    expect(librarySearchHref("miku cards", null)).toBe("/library?cat=cards&q=miku+cards");
    expect(librarySearchHref("miku songs", at("/library?cat=cards"))).toBe(
      "/library?cat=songs&q=miku+songs"
    );
  });

  it("opens a category that cannot search only for its name alone", () => {
    expect(librarySearchHref("gacha", null)).toBe("/library?cat=gacha");
    expect(librarySearchHref("miku gacha", null)).toBe("/library?q=miku+gacha");
  });

  it("opens a searchable extra category with the rest of the text", () => {
    expect(librarySearchHref("fixtures", null)).toBe("/library?cat=fixtures");
    expect(librarySearchHref("miku fixtures", null)).toBe("/library?cat=fixtures&q=miku");
  });

  it("keeps searching an extra category in view, with its own filters", () => {
    expect(librarySearchHref("x", at("/library?cat=news&tag=event"))).toBe(
      "/library?cat=news&tag=event&q=x"
    );
  });

  it("searches All from an extra category that cannot search", () => {
    expect(librarySearchHref("x", at("/library?cat=frames"))).toBe("/library?q=x");
  });

  it("does not switch tabs when the named category is the one in view", () => {
    expect(librarySearchHref("cards", at("/library?cat=cards"))).toBe("/library?cat=cards&q=cards");
  });
});

describe("event time", () => {
  const event = { startAt: 0, aggregateAt: 8 * 86_400_000 + 3_600_000 };
  it("counts the days an event runs", () => {
    expect(eventDays(event)).toBe(8);
    expect(eventDays({ startAt: null, aggregateAt: 1 })).toBeNull();
  });
  it("tells whether it is running", () => {
    expect(isOngoing(event, 1)).toBe(true);
    expect(isOngoing(event, event.aggregateAt)).toBe(false);
  });
});
