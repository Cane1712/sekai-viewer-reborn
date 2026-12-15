import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VirtualLiveTimelineDocument } from "#content/lib/domain/virtual-live-timeline.js";

const sdk = vi.hoisted(() => ({ getCostume3DsByRegionById: vi.fn() }));
vi.mock("@platform/sekai-master-api-sdk", () => sdk);
const raw = vi.hoisted(() => ({
  fetchRawMasterTable: vi.fn(async () => null as unknown[] | null),
  isRawMasterRegion: (region: string) => ["jp", "en", "tw", "kr", "cn"].includes(region)
}));
vi.mock("./master-db-raw", () => raw);
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://public-assets.test"
}));

import { addCostumeThumbnails } from "./virtual-live-costumes";

const event = (type: string, character3dId: number | null) => ({
  sourceIndex: 0,
  type,
  category: "cast" as const,
  startSec: 0,
  durationSec: null,
  endSec: null,
  characterName: null,
  character3dId,
  gameCharacterId: null,
  unit: null,
  displayName: null,
  voiceUrl: null,
  targetCharacter3dId: null,
  targetGameCharacterId: null,
  targetDisplayName: null,
  attributes: { kept: true }
});

const document = (): VirtualLiveTimelineDocument =>
  ({
    schemaVersion: 1,
    timelineName: null,
    declaredTotalEvents: null,
    totalEvents: 2,
    durationSec: null,
    characters: [],
    categoryCounts: {},
    typeCounts: {},
    events: [event("spawn", 7), event("talk", 7)]
  }) as unknown as VirtualLiveTimelineDocument;

const run = async () =>
  (await addCostumeThumbnails(document(), "https://master-api.test", "jp")).events;

describe("costume thumbnails on spawn events", () => {
  beforeEach(() => {
    sdk.getCostume3DsByRegionById.mockReset();
    raw.fetchRawMasterTable.mockReset();
    raw.fetchRawMasterTable.mockResolvedValue(null);
  });

  it("adds the head and body thumbnails the costume lookups resolve", async () => {
    raw.fetchRawMasterTable.mockResolvedValue([
      { id: 7, headCostume3dId: 11, bodyCostume3dId: 12 },
      { id: 8, headCostume3dId: 13, bodyCostume3dId: 14 }
    ]);
    sdk.getCostume3DsByRegionById.mockImplementation(async ({ path }: { path: { id: number } }) =>
      path.id === 11 ? { data: { assetbundleName: "head_a" } } : { error: { message: "missing" } }
    );

    const [spawn, talk] = await run();

    expect(raw.fetchRawMasterTable).toHaveBeenCalledWith("jp", "character3ds");
    // Only the costumes of characters that spawn are looked up.
    expect(
      sdk.getCostume3DsByRegionById.mock.calls
        .map((call) => (call[0] as { path: { id: number } }).path.id)
        .sort()
    ).toEqual([11, 12]);
    expect(spawn?.attributes.kept).toBe(true);
    expect(String(spawn?.attributes.headCostumeThumbnailUrl)).toContain(
      "thumbnail/costume/head_a.webp"
    );
    expect(spawn?.attributes).not.toHaveProperty("bodyCostumeThumbnailUrl");
    expect(talk?.attributes).toEqual({ kept: true });
  });

  it("leaves the events alone when the raw table is unavailable", async () => {
    const [spawn] = await run();

    expect(spawn?.attributes).toEqual({ kept: true });
    expect(sdk.getCostume3DsByRegionById).not.toHaveBeenCalled();
  });

  it("reports a failed table or costume lookup, but not a costume the API does not know", async () => {
    const report = async () => {
      const onIncomplete = vi.fn();
      await addCostumeThumbnails(document(), "https://master-api.test", "jp", onIncomplete);
      return onIncomplete.mock.calls.length > 0;
    };

    expect(await report()).toBe(true);

    raw.fetchRawMasterTable.mockResolvedValue([{ id: 7, headCostume3dId: 11 }]);
    sdk.getCostume3DsByRegionById.mockResolvedValue({
      error: { message: "missing" },
      response: new Response(null, { status: 404 })
    });
    expect(await report()).toBe(false);

    sdk.getCostume3DsByRegionById.mockResolvedValue({
      error: { message: "down" },
      response: new Response(null, { status: 503 })
    });
    expect(await report()).toBe(true);

    sdk.getCostume3DsByRegionById.mockRejectedValue(new Error("aborted"));
    expect(await report()).toBe(true);
  });

  it("ignores a costume whose bundle name is not a plain asset name", async () => {
    raw.fetchRawMasterTable.mockResolvedValue([{ id: 7, headCostume3dId: 11 }]);
    sdk.getCostume3DsByRegionById.mockResolvedValue({ data: { assetbundleName: "../secret" } });

    const [spawn] = await run();

    expect(spawn?.attributes).toEqual({ kept: true });
  });
});
