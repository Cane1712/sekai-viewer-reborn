// The hooks' base-path handling: Reborn's redirect and reroute helpers below `/classic`.
import { describe, expect, it } from "vitest";
import { rerouteUnderBase } from "./routing";
import { getRegionListRedirectUnderBase, toRebornCacheEvent } from "./server/request";

describe("region list redirect below the base path", () => {
  it("redirects a list without region to the saved region, keeping the base", () => {
    const response = getRegionListRedirectUnderBase(
      "GET",
      new URL("https://example.test/classic/cards?page=2"),
      "tw",
      "/classic"
    );
    expect(response?.status).toBeGreaterThanOrEqual(300);
    expect(response?.headers.get("location")).toMatch(/^\/classic\/cards\/tw(\?page=2)?$/);
  });

  it("leaves pages outside the base path and pages with a region alone", () => {
    expect(
      getRegionListRedirectUnderBase("GET", new URL("https://example.test/cards"), "tw", "/classic")
    ).toBeNull();
    expect(
      getRegionListRedirectUnderBase(
        "GET",
        new URL("https://example.test/classic/cards/jp"),
        "tw",
        "/classic"
      )
    ).toBeNull();
  });

  it("works on its own host", () => {
    const response = getRegionListRedirectUnderBase(
      "GET",
      new URL("https://example.test/cards"),
      undefined,
      ""
    );
    expect(response?.headers.get("location")).toMatch(/^\/cards\/[a-z]{2}$/);
  });
});

describe("unknown-region reroute below the base path", () => {
  it("reroutes an unknown region to a path that keeps the base", () => {
    expect(rerouteUnderBase("/classic/card/xx/4", "/classic")).toMatch(/^\/classic\/__/);
    expect(rerouteUnderBase("/classic/card/jp/4", "/classic")).toBeUndefined();
    expect(rerouteUnderBase("/card/xx/4", "")).toMatch(/^\/__/);
  });
});

describe("page-cache event", () => {
  it("presents the classic route id as Reborn's", () => {
    const event = toRebornCacheEvent({
      request: new Request("https://example.test/classic/"),
      route: { id: "/(classic)/card/[region]/[id]" },
      locals: {},
      isDataRequest: false
    });
    expect(event.route.id).toBe("/card/[region]/[id]");
  });
});
