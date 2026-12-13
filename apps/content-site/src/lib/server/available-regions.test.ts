import { describe, expect, it, vi } from "vitest";
import { loadAvailability, normalizeAvailableRegions } from "./available-regions";

describe("normalizeAvailableRegions", () => {
  it("reads a bare list, then a list under availableRegions or regions, also inside data", () => {
    expect(normalizeAvailableRegions(["jp", "xx", 3, "en"])).toEqual(["jp", "en"]);
    expect(normalizeAvailableRegions({ availableRegions: [], regions: ["tw"] })).toEqual(["tw"]);
    expect(normalizeAvailableRegions({ data: { availableRegions: ["kr", "cn"] } })).toEqual([
      "kr",
      "cn"
    ]);
  });

  it("finds nothing in other shapes", () => {
    expect(normalizeAvailableRegions(null)).toEqual([]);
    expect(normalizeAvailableRegions("jp")).toEqual([]);
    expect(normalizeAvailableRegions({ data: null, regions: "jp" })).toEqual([]);
    expect(normalizeAvailableRegions({ availability: { jp: true } })).toEqual([]);
  });

  it("reads region maps only when asked", () => {
    const payload = {
      data: { availability: { jp: true, en: { available: true }, tw: { exists: true }, kr: false } }
    };
    expect(normalizeAvailableRegions(payload, { regionMaps: true })).toEqual(["jp", "en", "tw"]);
    expect(normalizeAvailableRegions({ regions: { cn: "yes" } }, { regionMaps: true })).toEqual([]);
    expect(normalizeAvailableRegions(payload)).toEqual([]);
  });
});

describe("loadAvailability", () => {
  type Built = { value: string; data: unknown } | "fallback";
  const build = vi.fn((value: string, data: unknown): Built => ({ value, data }));
  // The lookup is made inside the test: a promise rejected while the table is built would be
  // reported as an unhandled rejection before any test awaits it.
  const run = (
    request: () => Promise<{ data?: unknown; error?: unknown }>,
    makeLookup: () => Promise<string> = () => Promise.resolve("item")
  ) => {
    const onFailure = vi.fn();
    const result = loadAvailability({
      lookup: makeLookup(),
      request,
      onFailure,
      fallback: "fallback" as Built,
      build
    });
    return { onFailure, result };
  };

  it("hands the lookup and the data to build on success", async () => {
    const { onFailure, result } = run(async () => ({ data: ["jp"] }));
    await expect(result).resolves.toEqual({ value: "item", data: ["jp"] });
    expect(onFailure).not.toHaveBeenCalled();
  });

  it("builds from null and reports a failure for an error response", async () => {
    const { onFailure, result } = run(async () => ({ error: { status: 503 } }));
    await expect(result).resolves.toEqual({ value: "item", data: null });
    expect(onFailure).toHaveBeenCalledOnce();
  });

  it.each([
    ["the request rejects", () => Promise.reject(new Error("down")), () => Promise.resolve("item")],
    [
      "the lookup rejects",
      async () => ({ data: [] }),
      () => Promise.reject<string>(new Error("down"))
    ]
  ])("returns the fallback and reports a failure when %s", async (_name, request, makeLookup) => {
    const { onFailure, result } = run(request, makeLookup);
    await expect(result).resolves.toBe("fallback");
    expect(onFailure).toHaveBeenCalledOnce();
  });

  it("returns the fallback when build rejects", async () => {
    build.mockImplementationOnce(() => {
      throw new Error("probe failed");
    });
    const { onFailure, result } = run(async () => ({ data: [] }));
    await expect(result).resolves.toBe("fallback");
    expect(onFailure).toHaveBeenCalledOnce();
  });
});
