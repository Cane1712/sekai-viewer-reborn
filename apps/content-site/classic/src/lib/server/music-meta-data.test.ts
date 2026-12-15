import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getMusicsByRegionByIdDifficulties } = vi.hoisted(() => ({
  getMusicsByRegionByIdDifficulties: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({ getMusicsByRegionByIdDifficulties }));

import { noteCountKey } from "./music-meta";
import { getMusicNoteCounts } from "./music-meta-data";

const counts = { data: { items: [{ musicDifficulty: "master", totalNoteCount: 1147 }] } };

describe("music note counts", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    getMusicsByRegionByIdDifficulties.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads the counts again a minute after every lookup failed", async () => {
    getMusicsByRegionByIdDifficulties.mockResolvedValue({ error: { status: 503 } });
    const read = () => getMusicNoteCounts("https://master-api.test", "en", [1, 2], 1000);

    expect(await read()).toBeNull();
    expect(await read()).toBeNull();
    expect(getMusicsByRegionByIdDifficulties).toHaveBeenCalledTimes(2);

    getMusicsByRegionByIdDifficulties.mockResolvedValue(counts);
    vi.setSystemTime(Date.now() + 61_000);

    expect((await read())?.get(noteCountKey(1, "master"))).toBe(1147);
    expect(getMusicsByRegionByIdDifficulties).toHaveBeenCalledTimes(4);
  });

  it("keeps a table with some counts for hours", async () => {
    getMusicsByRegionByIdDifficulties
      .mockResolvedValueOnce(counts)
      .mockRejectedValueOnce(new Error("down"));
    const read = () => getMusicNoteCounts("https://master-api.test", "kr", [1, 2], 1000);

    expect((await read())?.size).toBe(1);
    vi.setSystemTime(Date.now() + 61_000);
    expect((await read())?.size).toBe(1);
    expect(getMusicsByRegionByIdDifficulties).toHaveBeenCalledTimes(2);
  });
});
