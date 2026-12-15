import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearRawMasterTableCache,
  fetchRawMasterTable,
  getRawMasterTableUrl,
  isRawMasterRegion
} from "./master-db-raw.js";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

describe("raw master tables", () => {
  beforeEach(() => {
    clearRawMasterTableCache();
  });

  it("builds the per-region repository URL", () => {
    expect(getRawMasterTableUrl("jp", "mysekaiCharacterTalks")).toBe(
      "https://sekai-world.github.io/sekai-master-db-diff/mysekaiCharacterTalks.json"
    );
    expect(getRawMasterTableUrl("tw", "cards", "https://example.test/")).toBe(
      "https://example.test/sekai-master-db-tc-diff/cards.json"
    );
  });

  it("rejects table names that are not plain identifiers", () => {
    expect(() => getRawMasterTableUrl("jp", "../cards")).toThrow();
    expect(() => getRawMasterTableUrl("jp", "cards.json")).toThrow();
    expect(() => getRawMasterTableUrl("jp", "")).toThrow();
  });

  it("knows the regions", () => {
    expect(isRawMasterRegion("kr")).toBe(true);
    expect(isRawMasterRegion("toString")).toBe(false);
  });

  it("caches rows and shares one request between concurrent callers", async () => {
    const fetchMock = vi.fn(async () => jsonResponse([{ id: 1 }]));
    const [first, second] = await Promise.all([
      fetchRawMasterTable("jp", "cards", { fetch: fetchMock }),
      fetchRawMasterTable("jp", "cards", { fetch: fetchMock })
    ]);
    const third = await fetchRawMasterTable("jp", "cards", { fetch: fetchMock });

    expect(first).toEqual([{ id: 1 }]);
    expect(second).toBe(first);
    expect(third).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns null for a missing table and retries after the failure window", async () => {
    let time = 1_000;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ message: "not found" }, 404))
      .mockResolvedValueOnce(jsonResponse([{ id: 2 }]));
    const options = { fetch: fetchMock, now: () => time };

    expect(await fetchRawMasterTable("en", "missing", options)).toBeNull();
    expect(await fetchRawMasterTable("en", "missing", options)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    time += 61_000;
    expect(await fetchRawMasterTable("en", "missing", options)).toEqual([{ id: 2 }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns null when the source throws or the body is not an array", async () => {
    const failing = vi.fn(async () => {
      throw new Error("network");
    });
    expect(await fetchRawMasterTable("jp", "a", { fetch: failing })).toBeNull();

    const notArray = vi.fn(async () => jsonResponse({ rows: [] }));
    expect(await fetchRawMasterTable("jp", "b", { fetch: notArray })).toBeNull();
  });
});
