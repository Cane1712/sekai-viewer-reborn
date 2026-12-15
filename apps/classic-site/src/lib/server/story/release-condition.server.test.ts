import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchRawMasterTable = vi.hoisted(() => vi.fn());

vi.mock("#classic/server/master-db-raw.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#classic/server/master-db-raw.js")>()),
  fetchRawMasterTable
}));

const { loadReleaseConditionSentence } = await import("./release-condition.server.js");

describe("loadReleaseConditionSentence", () => {
  beforeEach(() => {
    fetchRawMasterTable.mockReset();
  });

  it("returns the sentence of the row with the id", async () => {
    fetchRawMasterTable.mockResolvedValue([
      { id: 1, sentence: "Clear the prologue" },
      { id: 2, sentence: "Reach rank 10" }
    ]);
    await expect(loadReleaseConditionSentence("jp", 2)).resolves.toBe("Reach rank 10");
    expect(fetchRawMasterTable).toHaveBeenCalledWith("jp", "releaseConditions", {});
  });

  it("passes the fetch option on", async () => {
    const fetch = vi.fn();
    fetchRawMasterTable.mockResolvedValue([]);
    await loadReleaseConditionSentence("en", 3, { fetch });
    expect(fetchRawMasterTable).toHaveBeenCalledWith("en", "releaseConditions", { fetch });
  });

  it("does not read the table when the id is unset or zero", async () => {
    await expect(loadReleaseConditionSentence("jp", undefined)).resolves.toBeNull();
    await expect(loadReleaseConditionSentence("jp", 0)).resolves.toBeNull();
    expect(fetchRawMasterTable).not.toHaveBeenCalled();
  });

  it("does not read the table of a region without raw master data", async () => {
    await expect(
      loadReleaseConditionSentence("xx" as Parameters<typeof loadReleaseConditionSentence>[0], 1)
    ).resolves.toBeNull();
    expect(fetchRawMasterTable).not.toHaveBeenCalled();
  });

  it("returns null when the table cannot be read", async () => {
    fetchRawMasterTable.mockResolvedValue(null);
    await expect(loadReleaseConditionSentence("jp", 1)).resolves.toBeNull();
  });

  it("returns null when no row has the id", async () => {
    fetchRawMasterTable.mockResolvedValue([{ id: 1, sentence: "Clear the prologue" }]);
    await expect(loadReleaseConditionSentence("jp", 9)).resolves.toBeNull();
  });

  it("returns null for an empty or non-text sentence", async () => {
    fetchRawMasterTable.mockResolvedValue([
      { id: 1, sentence: "" },
      { id: 2, sentence: 42 }
    ]);
    await expect(loadReleaseConditionSentence("jp", 1)).resolves.toBeNull();
    await expect(loadReleaseConditionSentence("jp", 2)).resolves.toBeNull();
  });

  it("returns null instead of throwing when the read fails", async () => {
    fetchRawMasterTable.mockRejectedValue(new Error("network"));
    await expect(loadReleaseConditionSentence("jp", 1)).resolves.toBeNull();
  });
});
