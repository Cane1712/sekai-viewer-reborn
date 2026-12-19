import { describe, expect, it } from "vitest";
import { extraHref, extraMoreHref, parseExtraQuery } from "./extra-query.js";

const params = (search: string): URLSearchParams => new URLSearchParams(search);

describe("extra library queries", () => {
  it("reads fixture conditions; a sub-genre needs its genre", () => {
    expect(
      parseExtraQuery("fixtures", params("q=%20bed%20&genre=2&sub=3&tag=5&order=desc"))
    ).toEqual({ cat: "fixtures", q: "bed", page: 1, genre: 2, sub: 3, tag: 5, order: "desc" });
    expect(parseExtraQuery("fixtures", params("sub=3&tag=x"))).toMatchObject({
      genre: null,
      sub: null,
      tag: null,
      order: "asc"
    });
  });

  it("writes addresses without defaults", () => {
    expect(extraHref(parseExtraQuery("fixtures", params("genre=2&sub=3")))).toBe(
      "/library?cat=fixtures&genre=2&sub=3"
    );
    expect(extraHref(parseExtraQuery("missions", params("family=normal&c=5")))).toBe(
      "/library?cat=missions"
    );
    expect(extraHref(parseExtraQuery("missions", params("family=character&c=5")))).toBe(
      "/library?cat=missions&family=character&c=5"
    );
    expect(extraHref(parseExtraQuery("frames", params("q=x")))).toBe("/library?cat=frames");
    expect(extraMoreHref(parseExtraQuery("soundtracks", params("category=2")), 3, "en")).toBe(
      "/api/list/soundtracks?cat=soundtracks&category=2&page=3&region=en"
    );
  });

  it("falls back to the defaults", () => {
    expect(parseExtraQuery("missions", params("family=event&c=99"))).toEqual({
      cat: "missions",
      page: 1,
      family: "normalMissions",
      character: 21
    });
    expect(parseExtraQuery("materials", params("tab=junk"))).toEqual({
      cat: "materials",
      q: "",
      tab: null
    });
    expect(parseExtraQuery("news", params("tag=bug"))).toEqual({ cat: "news", q: "", tag: "bug" });
    expect(parseExtraQuery("shop", params("type=tool"))).toMatchObject({ type: "tool" });
  });
});
