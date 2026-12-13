import { describe, expect, it } from "vitest";
import { DEFAULT_REGION } from "#lib/i18n/region.js";
import {
  getPageQueryTarget,
  getRegionQueryHref,
  getRegionQueryTarget,
  isRegionQueryRoute,
  parseRegionQuery,
  readRegionQuery,
  REGION_QUERY_ROUTE_IDS,
  withRegionQuery
} from "./region-query";

const url = (search = "") => new URL(`http://localhost/${search}`);

describe("region query routes", () => {
  it("covers the home page only: every other page has its region in the path", () => {
    expect([...REGION_QUERY_ROUTE_IDS]).toEqual(["/"]);
    expect(isRegionQueryRoute("/")).toBe(true);
    expect(isRegionQueryRoute("/cards/[region]")).toBe(false);
    expect(isRegionQueryRoute(null)).toBe(false);
    expect(isRegionQueryRoute(undefined)).toBe(false);
  });
});

describe("readRegionQuery", () => {
  it.each([
    ["?region=kr", "kr", "kr"],
    ["?region=jp", "jp", "jp"],
    ["?region=KR", null, DEFAULT_REGION],
    ["?region=xx", null, DEFAULT_REGION],
    ["?region=", null, DEFAULT_REGION],
    ["?region=kr&region=en", null, DEFAULT_REGION],
    ["", null, DEFAULT_REGION]
  ])("reads %j as %s, rendering %s", (search, parsed, rendered) => {
    expect(parseRegionQuery(url(search).searchParams)).toBe(parsed);
    expect(readRegionQuery(url(search).searchParams)).toBe(rendered);
  });
});

describe("withRegionQuery", () => {
  it.each([
    ["", "kr", "/?region=kr"],
    ["", DEFAULT_REGION, "/"],
    ["?region=kr", DEFAULT_REGION, "/"],
    ["?spoiler=true", "en", "/?region=en&spoiler=true"],
    ["?spoiler=true&region=tw", "en", "/?region=en&spoiler=true"],
    ["?region=tw&spoiler=true", DEFAULT_REGION, "/?spoiler=true"],
    ["?region=xx&region=cn", "cn", "/?region=cn"]
  ])("turns %j for %s into %s, region before spoiler", (search, region, href) => {
    expect(getRegionQueryHref(url(search), region as never)).toBe(href);
    expect(withRegionQuery(url(search), region as never).href).toBe(`http://localhost${href}`);
  });
});

describe("getRegionQueryTarget", () => {
  it("adds a saved region that is not the default", () => {
    expect(getRegionQueryTarget(url(), "/", "kr")?.href).toBe("http://localhost/?region=kr");
  });

  it("leaves the canonical URL of the default region alone", () => {
    expect(getRegionQueryTarget(url(), "/", DEFAULT_REGION)).toBeNull();
  });

  it("lets a valid region in the URL win over the saved one", () => {
    expect(getRegionQueryTarget(url("?region=en"), "/", "kr")).toBeNull();
    expect(getRegionQueryTarget(url("?region=jp"), "/", "kr")).toBeNull();
  });

  it("replaces an invalid region parameter", () => {
    expect(getRegionQueryTarget(url("?region=xx"), "/", "kr")?.href).toBe(
      "http://localhost/?region=kr"
    );
    expect(getRegionQueryTarget(url("?region=xx&spoiler=true"), "/", DEFAULT_REGION)?.href).toBe(
      "http://localhost/?spoiler=true"
    );
  });

  it("ignores pages with their region in the path", () => {
    expect(
      getRegionQueryTarget(new URL("http://localhost/cards/jp"), "/cards/[region]", "kr")
    ).toBeNull();
  });
});

describe("getPageQueryTarget", () => {
  it("applies the region and then the spoiler setting in one URL", () => {
    expect(getPageQueryTarget(url(), "/", { region: "kr", spoiler: true })?.href).toBe(
      "http://localhost/?region=kr&spoiler=true"
    );
    expect(getPageQueryTarget(url(), "/", { region: DEFAULT_REGION, spoiler: true })?.href).toBe(
      "http://localhost/?spoiler=true"
    );
    expect(
      getPageQueryTarget(url("?spoiler=true"), "/", { region: "kr", spoiler: false })?.href
    ).toBe("http://localhost/?region=kr");
  });

  it("returns null when the URL matches both settings", () => {
    expect(
      getPageQueryTarget(url("?region=kr&spoiler=true"), "/", { region: "kr", spoiler: true })
    ).toBeNull();
    expect(getPageQueryTarget(url(), "/", { region: DEFAULT_REGION, spoiler: false })).toBeNull();
  });

  it("applies only the spoiler setting on a spoiler page without a region query", () => {
    expect(
      getPageQueryTarget(new URL("http://localhost/stamps/jp"), "/stamps/[region]", {
        region: "kr",
        spoiler: true
      })?.href
    ).toBe("http://localhost/stamps/jp?spoiler=true");
  });
});
