import { describe, expect, it } from "vitest";
import { buildSkinSwitchHref, envSkinBaseUrl, withSearchParam } from "./skin-switch";

const at = (pathname: string, search = "", hash = "") => ({ pathname, search, hash });

describe("buildSkinSwitchHref", () => {
  it("returns null when the other skin is not configured", () => {
    expect(buildSkinSwitchHref(undefined, at("/cards/jp"))).toBeNull();
    expect(buildSkinSwitchHref(null, at("/cards/jp"))).toBeNull();
    expect(buildSkinSwitchHref("  ", at("/cards/jp"))).toBeNull();
  });

  it("keeps the path, query and fragment under the other skin's base", () => {
    expect(
      buildSkinSwitchHref("https://example.test/classic/", at("/card/jp/4", "?trained=1", "#skill"))
    ).toBe("https://example.test/classic/card/jp/4?trained=1#skill");
    expect(buildSkinSwitchHref("/classic", at("/"))).toBe("/classic/");
  });
});

describe("withSearchParam", () => {
  it("adds the parameter after the existing query and keeps the fragment", () => {
    expect(withSearchParam(at("/story-reader/event"), "region", "en")).toEqual(
      at("/story-reader/event", "?region=en")
    );
    expect(withSearchParam(at("/story-reader/card", "?q=a%20b", "#list"), "region", "tw")).toEqual(
      at("/story-reader/card", "?q=a%20b&region=tw", "#list")
    );
  });

  it("leaves a location that already names the parameter unchanged", () => {
    const location = at("/story-reader/event", "?region=jp");
    expect(withSearchParam(location, "region", "en")).toBe(location);
  });
});

describe("envSkinBaseUrl", () => {
  it("accepts an unset value, a URL and a path", () => {
    expect(envSkinBaseUrl(undefined)).toBe("");
    expect(envSkinBaseUrl("https://classic.test")).toBe("https://classic.test");
    expect(envSkinBaseUrl("/classic/")).toBe("/classic/");
  });

  it.each(["/classic?preview=1", "https://classic.test/#top", "/", " / ", "classic"])(
    "rejects %j, which the switch cannot append a page path to",
    (input) => {
      expect(() => envSkinBaseUrl(input)).toThrow();
    }
  );
});
