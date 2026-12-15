import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Small raw tables come through `fetchRawMasterTable`; the large ones (`cards`, `resourceBoxes`,
// `compactResourceBoxDetails`, `costume3dModels`) through `fetch` by URL.
const raw = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[] | null>,
  large: {} as Record<string, unknown>,
  fetchRawMasterTable: vi.fn()
}));
vi.mock("./master-db-raw", () => ({
  isRawMasterRegion: (region: string) => ["jp", "en", "tw", "kr", "cn"].includes(region),
  getRawMasterTableUrl: (region: string, table: string) =>
    `https://raw.test/${region}/${table}.json`,
  fetchRawMasterTable: raw.fetchRawMasterTable
}));

type CardRaw = typeof import("./card-raw");
let cardRaw: CardRaw;

const largeKey = (url: string): string => url.replace("https://raw.test/", "").replace(".json", "");

beforeEach(async () => {
  raw.tables = {};
  raw.large = {};
  raw.fetchRawMasterTable.mockReset();
  raw.fetchRawMasterTable.mockImplementation(
    async (region: string, table: string) => raw.tables[`${region}/${table}`] ?? null
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const key = largeKey(url);
      if (!(key in raw.large)) return new Response("missing", { status: 404 });
      const body = raw.large[key];
      if (body instanceof Error) throw body;
      return Response.json(body);
    })
  );
  // The reductions are cached per module instance: each test starts from an empty cache.
  vi.resetModules();
  cardRaw = await import("./card-raw");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const fetchedUrls = (): string[] => vi.mocked(fetch).mock.calls.map(([url]) => String(url));

describe("cardParametersAtLevel", () => {
  it("sums each parameter of the array form at the asked level", () => {
    const rows = [
      { cardLevel: 60, cardParameterType: "param1", power: 1000 },
      { cardLevel: 60, cardParameterType: "param2", power: 2000 },
      { cardLevel: 60, cardParameterType: "param3", power: 3000 },
      { cardLevel: 59, cardParameterType: "param1", power: 999 }
    ];
    expect(cardRaw.cardParametersAtLevel(rows, 60)).toEqual([1000, 2000, 3000]);
  });

  it("skips array rows that are not objects or name an unknown parameter", () => {
    const rows = [
      null,
      [1, 2],
      { cardLevel: 1, cardParameterType: "param4", power: 50 },
      { cardLevel: 1, cardParameterType: "param1", power: "10" },
      { cardLevel: 1, cardParameterType: "param2", power: 20 }
    ];
    expect(cardRaw.cardParametersAtLevel(rows, 1)).toEqual([0, 20, 0]);
  });

  it("reads the dict form by level index", () => {
    const dict = { param1: [10, 11, 12], param2: [20, 21, 22], param3: [30, 31] };
    expect(cardRaw.cardParametersAtLevel(dict, 3)).toEqual([12, 22, 0]);
  });

  it("answers zeros for a value of neither form", () => {
    expect(cardRaw.cardParametersAtLevel("cards", 1)).toEqual([0, 0, 0]);
    expect(cardRaw.cardParametersAtLevel(null, 1)).toEqual([0, 0, 0]);
  });
});

describe("fetchCardRawExtras", () => {
  beforeEach(() => {
    raw.tables["jp/cardRarities"] = [
      { cardRarityType: "rarity_4", maxLevel: 50, trainingMaxLevel: 60 },
      { cardRarityType: "rarity_2", maxLevel: 30 },
      { cardRarityType: "", maxLevel: 10 },
      { cardRarityType: "rarity_1" }
    ];
    raw.tables["jp/cardEpisodes"] = [
      { cardId: 1, power1BonusFixed: 100, power2BonusFixed: 100, power3BonusFixed: 100 },
      { cardId: 1, power1BonusFixed: 50 },
      { power1BonusFixed: 9999 }
    ];
    raw.large["jp/cards"] = [
      {
        id: 1,
        cardRarityType: "rarity_4",
        cardParameters: [
          { cardLevel: 60, cardParameterType: "param1", power: 1000 },
          { cardLevel: 60, cardParameterType: "param2", power: 1000 },
          { cardLevel: 60, cardParameterType: "param3", power: 1000 }
        ],
        specialTrainingPower1BonusFixed: 10,
        specialTrainingPower2BonusFixed: 20,
        specialTrainingPower3BonusFixed: 30,
        specialTrainingSkillId: 77,
        specialTrainingSkillName: "Trained"
      },
      {
        id: 2,
        cardRarityType: "rarity_2",
        cardParameters: { param1: Array(30).fill(5), param2: [], param3: [] },
        specialTrainingPower1BonusFixed: 500
      },
      { id: 3 },
      { cardRarityType: "rarity_4" },
      "not a card"
    ];
  });

  it("sums max level parameters, side story bonuses and the training bonus", async () => {
    const extras = await cardRaw.fetchCardRawExtras("jp");
    expect(extras?.get(1)).toEqual({
      power: 3000 + 350 + 60,
      specialTrainingSkillId: 77,
      specialTrainingSkillName: "Trained"
    });
  });

  it("adds no training bonus to a card that cannot be trained", async () => {
    const extras = await cardRaw.fetchCardRawExtras("jp");
    expect(extras?.get(2)).toEqual({
      power: 5,
      specialTrainingSkillId: null,
      specialTrainingSkillName: null
    });
  });

  it("keeps cards without a rarity at zero power and skips rows without an id", async () => {
    const extras = await cardRaw.fetchCardRawExtras("jp");
    expect(extras?.get(3)?.power).toBe(0);
    expect([...(extras?.keys() ?? [])]).toEqual([1, 2, 3]);
  });

  it("reads the large cards table once and answers later calls from the cache", async () => {
    await cardRaw.fetchCardRawExtras("jp");
    await cardRaw.fetchCardRawExtras("jp");
    expect(fetchedUrls().filter((url) => url.endsWith("/cards.json"))).toHaveLength(1);
  });

  it("shares one request between concurrent callers", async () => {
    const [first, second] = await Promise.all([
      cardRaw.fetchCardRawExtras("jp"),
      cardRaw.fetchCardRawExtras("jp")
    ]);
    expect(first).toBe(second);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("works without the rarity and side story tables", async () => {
    raw.tables["jp/cardRarities"] = null;
    raw.tables["jp/cardEpisodes"] = null;
    const extras = await cardRaw.fetchCardRawExtras("jp");
    expect(extras?.get(1)?.power).toBe(60);
  });

  it("answers null when the cards table is not a list", async () => {
    raw.large["jp/cards"] = { cards: [] };
    await expect(cardRaw.fetchCardRawExtras("jp")).resolves.toBeNull();
  });

  it("answers null when the cards table cannot be read and retries after a minute", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const cards = raw.large["jp/cards"];
    delete raw.large["jp/cards"];

    await expect(cardRaw.fetchCardRawExtras("jp")).resolves.toBeNull();
    raw.large["jp/cards"] = cards;
    await expect(cardRaw.fetchCardRawExtras("jp")).resolves.toBeNull();

    vi.setSystemTime(new Date("2026-01-01T00:01:01Z"));
    const extras = await cardRaw.fetchCardRawExtras("jp");
    expect(extras?.get(1)?.power).toBe(3410);
  });

  it("answers null when the request throws", async () => {
    raw.large["jp/cards"] = new Error("network down");
    await expect(cardRaw.fetchCardRawExtras("jp")).resolves.toBeNull();
  });

  it("answers null for a region without raw tables", async () => {
    await expect(cardRaw.fetchCardRawExtras("xx")).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("fetchCardRewardBoxes", () => {
  const costumeBox = {
    resourceBoxPurpose: "episode_reward",
    id: 10,
    details: [
      { resourceType: "costume_3d", resourceId: 500, resourceQuantity: 1 },
      { resourceType: "material", resourceId: 3, resourceQuantity: 5, assetbundleName: "m3" }
    ]
  };

  it("lists the details of the asked boxes and leaves unknown ids empty", async () => {
    raw.large["en/resourceBoxes"] = [
      {
        resourceBoxPurpose: "episode_reward",
        id: 11,
        details: [
          {
            resourceType: "material",
            resourceId: 3,
            resourceQuantity: 5,
            resourceLevel: 1,
            assetbundleName: "material3"
          },
          { resourceId: 4 },
          "bad detail"
        ]
      },
      { resourceBoxPurpose: "episode_reward", id: 12, details: [] },
      { resourceBoxPurpose: "shop_item", id: 11, details: [{ resourceType: "jewel" }] },
      { resourceBoxPurpose: "episode_reward", details: [{ resourceType: "jewel" }] },
      null
    ];
    const boxes = await cardRaw.fetchCardRewardBoxes("en", "episode_reward", [11, 12]);
    expect(boxes).toEqual({
      11: [
        {
          resourceType: "material",
          resourceId: 3,
          resourceQuantity: 5,
          resourceLevel: 1,
          resourceAssetbundleName: "material3"
        }
      ],
      12: []
    });
  });

  it("separates boxes of the two kept purposes by their id", async () => {
    raw.large["jp/resourceBoxes"] = [
      { resourceBoxPurpose: "episode_reward", id: 1, details: [{ resourceType: "jewel" }] },
      {
        resourceBoxPurpose: "master_lesson_reward",
        id: 1,
        details: [{ resourceType: "coin", resourceQuantity: 100 }]
      }
    ];
    const boxes = await cardRaw.fetchCardRewardBoxes("jp", "master_lesson_reward", [1]);
    expect(boxes[1].map((detail) => detail.resourceType)).toEqual(["coin"]);
  });

  it("reads the column table of TW, KR and CN when the box table has no details", async () => {
    raw.large["tw/resourceBoxes"] = [{ resourceBoxPurpose: "episode_reward", id: 7 }];
    raw.large["tw/compactResourceBoxDetails"] = {
      __ENUM__: {
        resourceBoxPurpose: ["episode_reward", "shop_item"],
        resourceType: ["material", "jewel"]
      },
      resourceBoxId: [7, 7, 8, 7, 7],
      resourceBoxPurpose: [0, 0, 1, 0, 0],
      resourceType: [0, 1, 0, 9, 0],
      resourceId: [3, null, 3, 1, 4],
      resourceQuantity: [10, 50, 1, 1, "x"],
      resourceLevel: [null, null, null, null, 2]
    };
    const boxes = await cardRaw.fetchCardRewardBoxes("tw", "episode_reward", [7, 8]);
    expect(boxes).toEqual({
      7: [
        {
          resourceType: "material",
          resourceId: 3,
          resourceQuantity: 10,
          resourceLevel: null,
          resourceAssetbundleName: null
        },
        {
          resourceType: "jewel",
          resourceId: null,
          resourceQuantity: 50,
          resourceLevel: null,
          resourceAssetbundleName: null
        },
        {
          resourceType: "material",
          resourceId: 4,
          resourceQuantity: null,
          resourceLevel: 2,
          resourceAssetbundleName: null
        }
      ],
      8: []
    });
  });

  it("serves the column table even when the box table is missing", async () => {
    raw.large["kr/compactResourceBoxDetails"] = {
      __ENUM__: { resourceBoxPurpose: ["master_lesson_reward"], resourceType: ["coin"] },
      resourceBoxId: [5],
      resourceBoxPurpose: [0],
      resourceType: [0],
      resourceId: [null],
      resourceQuantity: [300],
      resourceLevel: [null]
    };
    const boxes = await cardRaw.fetchCardRewardBoxes("kr", "master_lesson_reward", [5]);
    expect(boxes[5]).toEqual([
      expect.objectContaining({ resourceType: "coin", resourceQuantity: 300 })
    ]);
  });

  it("ignores a column table without its enums", async () => {
    raw.large["cn/compactResourceBoxDetails"] = { resourceBoxId: [5] };
    const boxes = await cardRaw.fetchCardRewardBoxes("cn", "episode_reward", [5]);
    expect(boxes).toEqual({ 5: [] });
  });

  it("does not ask JP or EN for a column table", async () => {
    raw.large["en/resourceBoxes"] = [];
    await cardRaw.fetchCardRewardBoxes("en", "episode_reward", [1]);
    expect(fetchedUrls()).toEqual(["https://raw.test/en/resourceBoxes.json"]);
  });

  it("answers empty lists when no box table can be read", async () => {
    await expect(cardRaw.fetchCardRewardBoxes("jp", "episode_reward", [1, 2])).resolves.toEqual({
      1: [],
      2: []
    });
  });

  it("answers empty lists for a region without raw tables", async () => {
    await expect(cardRaw.fetchCardRewardBoxes("xx", "episode_reward", [1])).resolves.toEqual({
      1: []
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("names a costume reward by the JP costume thumbnail", async () => {
    raw.large["jp/resourceBoxes"] = [costumeBox];
    raw.large["jp/costume3dModels"] = [
      { costume3dId: 500, unit: "piapro", thumbnailAssetbundleName: "cos500" },
      { costume3dId: 500, unit: "street", thumbnailAssetbundleName: "cos500" },
      { costume3dId: 999, unit: "piapro", thumbnailAssetbundleName: "unwanted" }
    ];
    const boxes = await cardRaw.fetchCardRewardBoxes("jp", "episode_reward", [10], "street");
    expect(boxes[10]).toEqual([
      expect.objectContaining({ resourceType: "costume_3d", resourceAssetbundleName: "cos500" }),
      expect.objectContaining({ resourceType: "material", resourceAssetbundleName: "m3" })
    ]);
  });

  it("picks the unit's own thumbnail of a costume that differs by unit", async () => {
    raw.large["jp/resourceBoxes"] = [costumeBox];
    raw.large["jp/costume3dModels"] = [
      { costume3dId: 500, unit: "piapro", thumbnailAssetbundleName: "cos500_vs" },
      { costume3dId: 500, unit: "street", thumbnailAssetbundleName: "cos500_street" },
      { costume3dId: 500, unit: "idol" }
    ];
    const street = await cardRaw.fetchCardRewardBoxes("jp", "episode_reward", [10], "street");
    const idol = await cardRaw.fetchCardRewardBoxes("jp", "episode_reward", [10], "idol");
    const none = await cardRaw.fetchCardRewardBoxes("jp", "episode_reward", [10]);
    expect(street[10][0].resourceAssetbundleName).toBe("cos500_street");
    expect(idol[10][0].resourceAssetbundleName).toBe("cos500_vs");
    expect(none[10][0].resourceAssetbundleName).toBe("cos500_vs");
  });

  it("falls back to the first thumbnail when the costume has no piapro row", async () => {
    raw.large["jp/resourceBoxes"] = [costumeBox];
    raw.large["jp/costume3dModels"] = [
      { costume3dId: 500, thumbnailAssetbundleName: "cos500_any" },
      { costume3dId: 500, unit: "idol", thumbnailAssetbundleName: "cos500_idol" }
    ];
    const boxes = await cardRaw.fetchCardRewardBoxes("jp", "episode_reward", [10], "street");
    expect(boxes[10][0].resourceAssetbundleName).toBe("cos500_any");
  });

  it("uses the JP costume table for another region's costume rewards", async () => {
    raw.large["en/resourceBoxes"] = [costumeBox];
    raw.large["jp/resourceBoxes"] = [costumeBox];
    raw.large["jp/costume3dModels"] = [
      { costume3dId: 500, unit: "piapro", thumbnailAssetbundleName: "cos500" }
    ];
    const boxes = await cardRaw.fetchCardRewardBoxes("en", "episode_reward", [10]);
    expect(boxes[10][0].resourceAssetbundleName).toBe("cos500");
    expect(fetchedUrls()).toContain("https://raw.test/jp/costume3dModels.json");
  });

  it("keeps a costume reward unnamed when the costume table cannot be read", async () => {
    raw.large["jp/resourceBoxes"] = [costumeBox];
    const boxes = await cardRaw.fetchCardRewardBoxes("jp", "episode_reward", [10]);
    expect(boxes[10][0]).toEqual(
      expect.objectContaining({ resourceType: "costume_3d", resourceAssetbundleName: null })
    );
  });

  it("keeps a costume reward unnamed when its costume has no thumbnail", async () => {
    raw.large["jp/resourceBoxes"] = [
      {
        resourceBoxPurpose: "episode_reward",
        id: 10,
        details: [{ resourceType: "costume_3d", resourceId: 500 }, { resourceType: "costume_3d" }]
      }
    ];
    raw.large["jp/costume3dModels"] = [{ costume3dId: 501, thumbnailAssetbundleName: "other" }];
    const boxes = await cardRaw.fetchCardRewardBoxes("jp", "episode_reward", [10]);
    expect(boxes[10].map((detail) => detail.resourceAssetbundleName)).toEqual([null, null]);
  });

  it("does not read the costume table for boxes without costumes", async () => {
    raw.large["jp/resourceBoxes"] = [
      { resourceBoxPurpose: "episode_reward", id: 1, details: [{ resourceType: "jewel" }] }
    ];
    await cardRaw.fetchCardRewardBoxes("jp", "episode_reward", [1]);
    expect(fetchedUrls()).not.toContain("https://raw.test/jp/costume3dModels.json");
  });
});

describe("fetchCardMasterLessons", () => {
  it("lists one rarity's lessons in rank order with their material costs", async () => {
    raw.tables["jp/masterLessons"] = [
      {
        cardRarityType: "rarity_4",
        masterRank: 2,
        power1BonusFixed: 600,
        power2BonusFixed: 600,
        power3BonusFixed: 600,
        costs: [
          { resourceType: "material", resourceId: 40, quantity: 2, unit: "street" },
          { resourceType: "material", resourceId: 41, characterId: 5 },
          { resourceType: "coin", resourceId: 1, quantity: 100 },
          { resourceType: "material" },
          null
        ]
      },
      { cardRarityType: "rarity_4", masterRank: 1, power1BonusFixed: 300 },
      { cardRarityType: "rarity_3", masterRank: 1 },
      { cardRarityType: "rarity_4" }
    ];
    const lessons = await cardRaw.fetchCardMasterLessons("jp", "rarity_4");
    expect(lessons).toEqual([
      { masterRank: 0, power: [0, 0, 0], costs: [] },
      { masterRank: 1, power: [300, 0, 0], costs: [] },
      {
        masterRank: 2,
        power: [600, 600, 600],
        costs: [
          { resourceId: 40, quantity: 2, unit: "street", characterId: null },
          { resourceId: 41, quantity: 0, unit: null, characterId: 5 }
        ]
      }
    ]);
  });

  it("answers no lessons when the table is missing or the region has none", async () => {
    await expect(cardRaw.fetchCardMasterLessons("jp", "rarity_4")).resolves.toEqual([]);
    await expect(cardRaw.fetchCardMasterLessons("xx", "rarity_4")).resolves.toEqual([]);
    expect(raw.fetchRawMasterTable).toHaveBeenCalledTimes(1);
  });
});

describe("fetchCardMasterLessonRewards", () => {
  it("maps one card's master ranks to their reward boxes", async () => {
    raw.tables["en/masterLessonRewards"] = [
      { cardId: 1, masterRank: 1, resourceBoxId: 101 },
      { cardId: 1, masterRank: 2, resourceBoxId: 102 },
      { cardId: 2, masterRank: 1, resourceBoxId: 201 },
      { cardId: 1, masterRank: 3 },
      { cardId: 1, resourceBoxId: 104 }
    ];
    await expect(cardRaw.fetchCardMasterLessonRewards("en", 1)).resolves.toEqual([
      { masterRank: 1, resourceBoxId: 101 },
      { masterRank: 2, resourceBoxId: 102 }
    ]);
  });

  it("answers none for a region without raw tables", async () => {
    await expect(cardRaw.fetchCardMasterLessonRewards("xx", 1)).resolves.toEqual([]);
    await expect(cardRaw.fetchCardMasterLessonRewards("jp", 1)).resolves.toEqual([]);
  });
});

describe("fetchCardEpisodeItems", () => {
  it("lists each side story's costs and reward boxes by its id", async () => {
    raw.tables["jp/cardEpisodes"] = [
      {
        id: 11,
        cardId: 1,
        costs: [{ resourceId: 3, quantity: 10 }, { resourceId: 4 }, { quantity: 1 }, null],
        rewardResourceBoxIds: [101, "102", null]
      },
      { id: 12, cardId: 1 },
      { id: 21, cardId: 2, costs: [{ resourceId: 3, quantity: 1 }] },
      { cardId: 1 }
    ];
    await expect(cardRaw.fetchCardEpisodeItems("jp", 1)).resolves.toEqual({
      "11": {
        costs: [
          { resourceId: 3, quantity: 10 },
          { resourceId: 4, quantity: 0 }
        ],
        rewardBoxIds: [101]
      },
      "12": { costs: [], rewardBoxIds: [] }
    });
  });

  it("answers no side stories without the table", async () => {
    await expect(cardRaw.fetchCardEpisodeItems("jp", 1)).resolves.toEqual({});
    await expect(cardRaw.fetchCardEpisodeItems("xx", 1)).resolves.toEqual({});
  });
});

describe("fetchCardCutInMusicId", () => {
  it("finds the song whose 3DMV has the card's cut-in", async () => {
    raw.tables["jp/another3dmvCutIns"] = [
      { cardId: 1, musicId: 74 },
      { cardId: 2, musicId: 75 },
      { cardId: 3 }
    ];
    await expect(cardRaw.fetchCardCutInMusicId("jp", 2)).resolves.toBe(75);
    await expect(cardRaw.fetchCardCutInMusicId("jp", 3)).resolves.toBeNull();
    await expect(cardRaw.fetchCardCutInMusicId("jp", 4)).resolves.toBeNull();
  });

  it("answers null without the table", async () => {
    await expect(cardRaw.fetchCardCutInMusicId("xx", 1)).resolves.toBeNull();
    await expect(cardRaw.fetchCardCutInMusicId("jp", 1)).resolves.toBeNull();
  });
});

describe("fetchRawSkill", () => {
  it("returns the skill row with the asked id", async () => {
    const row = { id: 77, description: "Up {{1;v}}%" };
    raw.tables["jp/skills"] = [{ id: 76 }, row];
    await expect(cardRaw.fetchRawSkill("jp", 77)).resolves.toBe(row);
    await expect(cardRaw.fetchRawSkill("jp", 78)).resolves.toBeNull();
  });

  it("answers null without the table", async () => {
    await expect(cardRaw.fetchRawSkill("xx", 77)).resolves.toBeNull();
    await expect(cardRaw.fetchRawSkill("jp", 77)).resolves.toBeNull();
  });
});

describe("fetchMaterialNames", () => {
  it("names only the asked materials", async () => {
    raw.tables["jp/materials"] = [
      { id: 3, name: "Wish Piece" },
      { id: 4, name: "Miracle Gem" },
      { id: 5, name: "" },
      { name: "No id" }
    ];
    await expect(cardRaw.fetchMaterialNames("jp", [3, 5])).resolves.toEqual({ 3: "Wish Piece" });
  });

  it("reads nothing when no material is asked", async () => {
    await expect(cardRaw.fetchMaterialNames("jp", [])).resolves.toEqual({});
    await expect(cardRaw.fetchMaterialNames("xx", [3])).resolves.toEqual({});
    expect(raw.fetchRawMasterTable).not.toHaveBeenCalled();
  });
});
