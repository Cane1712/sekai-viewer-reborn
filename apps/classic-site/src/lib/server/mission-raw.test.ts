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
import {
  fetchBeginnerMissions,
  fetchBondsRankRewards,
  fetchHonorMissions,
  fetchResourceBoxIndex,
  findBondsCutInVoices
} from "./mission-raw";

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
  it("keeps only reward box purposes the pages use, with an id", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json([
        null,
        { resourceBoxPurpose: "mission_reward", id: "7", details: [] },
        { id: 8, details: [] },
        { resourceBoxPurpose: "bonds_reward", id: 5 },
        ...resourceBoxes
      ])
    );
    const index = await fetchResourceBoxIndex("en");
    expect([...(index?.keys() ?? [])].sort()).toEqual([
      "bonds_reward:1",
      "bonds_reward:5",
      "mission_reward:1015",
      "mission_reward:2001"
    ]);
    expect(index?.get("bonds_reward:5")).toEqual([]);
  });

  it("answers no reward boxes for a region without raw tables or a table that is not a list", async () => {
    await expect(fetchResourceBoxIndex("kr")).resolves.toBeNull();
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ rows: [] }));
    await expect(fetchResourceBoxIndex("jp")).resolves.toBeNull();
  });

  it("skips missions without an id and leaves unknown rewards unnamed", async () => {
    raw.tables.honorMissions = [
      { seq: 1, sentence: "No id" },
      { id: 102, rewards: [{ resourceBoxId: 2001 }, {}] }
    ];
    raw.tables.gachaTickets = null;
    expect(await fetchHonorMissions("https://api.test", "jp")).toEqual([
      {
        id: 102,
        seq: 102,
        honorMissionType: "",
        requirement: null,
        sentence: "",
        rewards: [
          expect.objectContaining({ resourceType: "jewel" }),
          expect.not.objectContaining({ resourceName: expect.anything() })
        ],
        honor: null
      }
    ]);
  });

  it("leaves a title reward the title index lacks unnamed", async () => {
    fetchHonorIndex.mockResolvedValue({ honors: [], byId: new Map(), honorTypes: [] });
    const [item] = (await fetchHonorMissions("https://api.test", "jp")) ?? [];
    expect(item?.rewards).toEqual([
      expect.not.objectContaining({ resourceName: expect.anything() })
    ]);
    expect(item?.honor).toBeNull();
  });

  it("reads beginner mission defaults and skips rows without an id", async () => {
    raw.tables.beginnerMissions = [{ seq: 1 }, { id: 4, beginnerMissionCategory: "story" }];
    expect(await fetchBeginnerMissions("https://api.test", "jp")).toEqual([
      {
        id: 4,
        seq: 4,
        beginnerMissionType: "",
        beginnerMissionCategory: "story",
        requirement: null,
        sentence: "",
        rewards: []
      }
    ]);
    await expect(fetchBeginnerMissions("https://api.test", "kr")).resolves.toBeNull();
  });

  it("names Kizuna word rewards and lists cut-in voice clips", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json([
        {
          resourceBoxPurpose: "bonds_reward",
          id: 1,
          details: [
            { seq: 1, resourceType: "bonds_honor_word", resourceId: 7 },
            { seq: 2, resourceType: "bonds_honor_word", resourceId: 8 },
            { seq: 3, resourceType: "bonds_honor_word" },
            { seq: 4, resourceType: "honor", resourceId: 105 }
          ]
        }
      ])
    );
    raw.tables.bondsHonorWords = [
      { id: 7, name: "Together", assetbundleName: "word_7" },
      { id: 8 },
      { name: "No id" }
    ];
    raw.tables.releaseConditions = [
      {
        id: 50,
        releaseConditionType: "bonds_rank",
        releaseConditionTypeId: 10102,
        releaseConditionTypeLevel: 3
      }
    ];
    raw.tables.ingameCutinCharacters = [
      { releaseConditionId: 50, assetbundleName1: "cutin_a", assetbundleName2: "cutin_b" }
    ];
    const rewards = await fetchBondsRankRewards("https://api.test", "en", 10102);
    expect(rewards?.[0]?.rewards).toEqual([
      expect.objectContaining({ resourceName: "Together", resourceAssetbundleName: "word_7" }),
      expect.not.objectContaining({ resourceName: expect.anything() }),
      expect.objectContaining({ resourceId: null }),
      expect.objectContaining({ resourceName: "39!" })
    ]);
    expect(rewards?.[0]?.rewards[1]).toHaveProperty("resourceId", 8);
    expect(rewards?.[1]).toEqual({
      id: 2,
      rank: 3,
      bondsRewardType: "cut_in_voice",
      description: "Voice",
      rewards: [],
      cutInVoices: ["cutin_a", "cutin_b"]
    });
  });

  it("lists Kizuna rewards without title names when the titles cannot be read", async () => {
    fetchHonorIndex.mockRejectedValueOnce(new Error("down"));
    const rewards = await fetchBondsRankRewards("https://api.test", "jp", 10102);
    expect(rewards?.[0]?.rewards).toEqual([
      expect.objectContaining({ resourceType: "jewel", resourceQuantity: 50 })
    ]);
  });

  it("answers no Kizuna rewards for a region without raw tables or without the reward table", async () => {
    await expect(fetchBondsRankRewards("https://api.test", "kr", 10102)).resolves.toBeNull();
    raw.tables.bondsRewards = null;
    await expect(fetchBondsRankRewards("https://api.test", "jp", 10102)).resolves.toBeNull();
  });

  it("falls back to the rank for a reward without an id and skips rows without a rank", async () => {
    raw.tables.bondsRewards = [
      { bondsGroupId: 5, rank: 4, bondsRewardType: "resource", resourceBoxId: 404 },
      { bondsGroupId: 5, bondsRewardType: "resource" }
    ];
    expect(await fetchBondsRankRewards("https://api.test", "jp", 5)).toEqual([
      {
        id: 4,
        rank: 4,
        bondsRewardType: "resource",
        description: null,
        rewards: [],
        cutInVoices: []
      }
    ]);
  });
});

describe("Kizuna cut-in voices", () => {
  const conditions = [
    {
      id: 1,
      releaseConditionType: "bonds_rank",
      releaseConditionTypeId: 10,
      releaseConditionTypeLevel: 5
    },
    {
      id: 2,
      releaseConditionType: "card_level",
      releaseConditionTypeId: 10,
      releaseConditionTypeLevel: 5
    }
  ];

  it("lists both clips of every cut-in the pair's rank unlocks", () => {
    expect(
      findBondsCutInVoices(10, 5, conditions, [
        { releaseConditionId: 1, assetbundleName1: "a1", assetbundleName2: "a2" },
        { releaseConditionId: 1, assetbundleName1: "b1", assetbundleName2: "" },
        { releaseConditionId: 2, assetbundleName1: "c1" }
      ])
    ).toEqual(["a1", "a2", "b1"]);
  });

  it("lists none for a rank without a release condition", () => {
    expect(
      findBondsCutInVoices(10, 6, conditions, [{ releaseConditionId: 1, assetbundleName1: "a1" }])
    ).toEqual([]);
    expect(findBondsCutInVoices(11, 5, conditions, [])).toEqual([]);
  });
});
