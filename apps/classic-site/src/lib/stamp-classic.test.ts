import { describe, expect, it } from "vitest";
import {
  countStampListFilters,
  parseClassicStampListQuery,
  toClassicStampSearchParams
} from "./stamp-classic";

describe("classic stamp list query", () => {
  it("lists the newest stamps first unless the URL asks for ascending", () => {
    expect(parseClassicStampListQuery(new URLSearchParams("")).sortOrder).toBe("desc");
    expect(parseClassicStampListQuery(new URLSearchParams("sort_order=desc")).sortOrder).toBe(
      "desc"
    );
    expect(parseClassicStampListQuery(new URLSearchParams("sort_order=asc")).sortOrder).toBe("asc");
  });

  it("writes only the ascending order and keeps the other parameters", () => {
    const query = parseClassicStampListQuery(
      new URLSearchParams("character=1&second=2&category=bond&name=hi&spoiler=true")
    );
    const params = toClassicStampSearchParams(query, 3);
    expect(params.get("sort_order")).toBeNull();
    expect(params.get("page")).toBe("3");
    expect(params.get("character")).toBe("1");
    expect(params.get("second")).toBe("2");
    expect(params.get("spoiler")).toBe("true");
    expect(toClassicStampSearchParams({ ...query, sortOrder: "asc" }).get("sort_order")).toBe(
      "asc"
    );
    expect(countStampListFilters(query)).toBe(4);
  });
});
