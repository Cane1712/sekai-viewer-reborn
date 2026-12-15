import { describe, expect, it } from "vitest";
import { base, buildRebornHref, stripBase, withBase } from "./paths";

// The generic cases live in the kit's suite; these check that the wrappers default to this
// build's base path (`/classic` under the test config).
describe("helpers bound to the build's base path", () => {
  it("default to the configured base", () => {
    expect(base).toBe("/classic");
    expect(stripBase("/classic/tracker/jp")).toBe("/tracker/jp");
    expect(withBase("/tracker/jp")).toBe("/classic/tracker/jp");
    expect(
      buildRebornHref(
        "https://reborn.example/",
        { pathname: "/classic/tracker/jp", search: "?eventId=34", hash: "" },
        ["/tracker/[region]"]
      )
    ).toBe("https://reborn.example/tracker/jp?eventId=34");
  });

  it("still take an explicit base", () => {
    expect(stripBase("/tracker/jp", "")).toBe("/tracker/jp");
    expect(withBase("/tracker/jp", "")).toBe("/tracker/jp");
  });
});
