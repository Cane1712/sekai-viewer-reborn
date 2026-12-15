import { beforeEach, describe, expect, it, vi } from "vitest";

const raw = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[] | null>,
  fetchRawMasterTable: vi.fn()
}));
vi.mock("./master-db-raw", () => ({
  isRawMasterRegion: (region: string) => ["jp", "en"].includes(region),
  getRawMasterTableUrl: (region: string, table: string) =>
    `https://raw.test/${region}/${table}.json`,
  fetchRawMasterTable: raw.fetchRawMasterTable
}));
const { fetchHonorIndex } = vi.hoisted(() => ({ fetchHonorIndex: vi.fn() }));
vi.mock("./honor-index", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./honor-index")>()),
  fetchHonorIndex
}));

import { clearHonorIndexCache } from "./honor-index";
import { fetchBeginnerMissions, fetchBondsRankRewards, fetchHonorMissions } from "./mission-raw";

const resourceBoxes = [
  {
    resourceBoxPurpose: "mission_reward",
    id: 1015,
    details: [
      { resourceBoxId: 1015, seq: 1, resourceType: "honor", resourceId: 105, resourceQuantity: 1 }
    ]
  },
  {
    resourceBoxPurpose: "mission_reward",
    id: 2001,
    details: [
      {
        resourceBoxId: 2001,
        seq: 2,
        resourceType: "gacha_ticket",
        resourceId: 3,
        resourceQuantity: 1
      },
      { resourceBoxId: 2001, seq: 1, resourceType: "jewel", resourceQuantity: 50 }
    ]
  },
  {
    resourceBoxPurpose: "bonds_reward",
    id: 1,
    details: [{ resourceBoxId: 1, seq: 1, resourceType: "jewel", resourceQuantity: 50 }]
  },
  { resourceBoxPurpose: "shop_item", id: 9, details: [] }
];

const honor = { id: 105, name: "39!", honorRarity: "low", group: null, levels: [] };

describe("raw mission tables", () => {
  beforeEach(() => {
    clearHonorIndexCache();
    raw.tables = {
      honorMissions: [
        {
          id: 101,
          seq: 1,
          honorMissionType: "clear_live",
          requirement: 39,
          sentence: "Clear 39.",
          rewards: [{ resourceBoxId: 1015 }]
        }
      ],
      beginnerMissions: [
        {
          id: 1,
          seq: 1,
          beginnerMissionType: "read",
          sentence: "Read.",
          rewards: [{ resourceBoxId: 2001 }]
        }
      ],
      gachaTickets: [{ id: 3, name: "Ticket", assetbundleName: "ticket3" }],
      bondsRewards: [
        {
          id: 2,
          bondsGroupId: 10102,
          rank: 3,
          bondsRewardType: "cut_in_voice",
          description: "Voice"
        },
        {
          id: 1,
          bondsGroupId: 10102,
          rank: 2,
          bondsRewardType: "resource",
          resourceBoxId: 1,
          description: "Crystals"
        },
        { id: 3, bondsGroupId: 99, rank: 2, bondsRewardType: "resource", resourceBoxId: 1 }
      ]
    };
    raw.fetchRawMasterTable.mockReset();
    raw.fetchRawMasterTable.mockImplementation(
      async (_region: string, table: string) => raw.tables[table] ?? null
    );
    fetchHonorIndex.mockReset();
    fetchHonorIndex.mockResolvedValue({
      honors: [honor],
      byId: new Map([[105, honor]]),
      honorTypes: []
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(resourceBoxes))
    );
  });

  it("joins title missions with their reward box and title", async () => {
    const items = await fetchHonorMissions("https://api.test", "jp");
    expect(items).toEqual([
      expect.objectContaining({
        id: 101,
        honorMissionType: "clear_live",
        requirement: 39,
        honor,
        rewards: [
          expect.objectContaining({
            resourceType: "honor",
            resourceId: 105,
            resourceName: "39!",
            resourceRarity: "low"
          })
        ]
      })
    ]);
    expect(fetch).toHaveBeenCalledWith("https://raw.test/jp/resourceBoxes.json", expect.anything());
  });

  it("orders beginner rewards and names gacha tickets", async () => {
    const items = await fetchBeginnerMissions("https://api.test", "jp");
    expect(items?.[0].rewards.map((detail) => detail.resourceType)).toEqual([
      "jewel",
      "gacha_ticket"
    ]);
    expect(items?.[0].rewards[1]).toMatchObject({
      resourceName: "Ticket",
      resourceAssetbundleName: "ticket3"
    });
  });

  it("lists one pair's Kizuna rank rewards in rank order", async () => {
    const rewards = await fetchBondsRankRewards("https://api.test", "jp", 10102);
    expect(rewards?.map((reward) => reward.rank)).toEqual([2, 3]);
    expect(rewards?.[0].rewards).toEqual([
      expect.objectContaining({ resourceType: "jewel", resourceQuantity: 50 })
    ]);
    expect(rewards?.[1].rewards).toEqual([]);
  });

  it("fails the Kizuna rank rewards when their boxes could not be read and retries", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("down", { status: 503 }));

    await expect(fetchBondsRankRewards("https://api.test", "jp", 10102)).resolves.toBeNull();
    const retried = await fetchBondsRankRewards("https://api.test", "jp", 10102);

    expect(retried?.[0].rewards).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("fails a mission list whose rewards could not be read and retries on the next request", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("down", { status: 503 }));

    await expect(fetchBeginnerMissions("https://api.test", "jp")).resolves.toBeNull();
    const retried = await fetchBeginnerMissions("https://api.test", "jp");

    expect(retried?.[0].rewards).toHaveLength(2);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("fails the title missions when their titles could not be read", async () => {
    fetchHonorIndex.mockRejectedValueOnce(new Error("down"));

    await expect(fetchHonorMissions("https://api.test", "jp")).resolves.toBeNull();
    await expect(fetchHonorMissions("https://api.test", "jp")).resolves.toEqual([
      expect.objectContaining({ honor })
    ]);
  });

  it("returns null for a region without raw tables or a missing table", async () => {
    await expect(fetchHonorMissions("https://api.test", "kr")).resolves.toBeNull();
    raw.tables.honorMissions = null;
    await expect(fetchHonorMissions("https://api.test", "en")).resolves.toBeNull();
  });
});
