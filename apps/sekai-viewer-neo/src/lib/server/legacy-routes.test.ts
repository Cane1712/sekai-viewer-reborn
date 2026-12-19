import { describe, expect, it } from "vitest";
import { legacyListHref } from "./legacy-routes.js";

describe("old list pages", () => {
  it("lead to their Library tab with the server", () => {
    expect(legacyListHref("gachas", "tw", new URLSearchParams())).toBe(
      "/library?cat=gacha&region=tw"
    );
    expect(legacyListHref("cards", "xx", new URLSearchParams("page=3"))).toBe("/library?cat=cards");
  });

  it("keep the conditions Neo understands", () => {
    expect(
      legacyListHref(
        "mysekai/fixtures",
        "jp",
        new URLSearchParams("name=bed&main_genre_id=2&sub_genre_id=3&unit=7&sort_order=desc")
      )
    ).toBe("/library?cat=fixtures&q=bed&genre=2&sub=3&tag=7&order=desc&region=jp");
    expect(
      legacyListHref(
        "missions",
        undefined,
        new URLSearchParams("family=characterMissionV2s&character=5")
      )
    ).toBe("/library?cat=missions&family=character&c=5");
  });
});
