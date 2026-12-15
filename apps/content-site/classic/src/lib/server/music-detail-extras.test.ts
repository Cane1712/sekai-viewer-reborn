import { describe, expect, it } from "vitest";
import {
  buildMusicAchievements,
  pickAchievementBoxes,
  pickDanceMembers
} from "./music-detail-extras";

describe("music detail extras", () => {
  const boxes = pickAchievementBoxes([
    {
      id: 1,
      resourceBoxPurpose: "music_achievement",
      details: [
        { resourceBoxId: 1, seq: 2, resourceType: "coin", resourceQuantity: 500 },
        { resourceBoxId: 1, seq: 1, resourceType: "jewel", resourceQuantity: 10 }
      ]
    },
    { id: 2, resourceBoxPurpose: "music_achievement", details: [{ resourceType: "material" }] },
    { id: 1, resourceBoxPurpose: "mission_reward", details: [{ resourceType: "honor" }] }
  ]);

  it("keeps only music achievement boxes, items in seq order", () => {
    expect([...boxes.keys()]).toEqual([1, 2]);
    expect(boxes.get(1)?.map((detail) => detail.resourceType)).toEqual(["jewel", "coin"]);
  });

  it("splits score rank and per-difficulty combo rewards in classic's order", () => {
    const result = buildMusicAchievements(
      [
        {
          id: 4,
          musicAchievementType: "score_rank",
          musicAchievementTypeValue: "RANK_S",
          resourceBoxId: 2
        },
        {
          id: 1,
          musicAchievementType: "score_rank",
          musicAchievementTypeValue: "RANK_C",
          resourceBoxId: 1
        },
        {
          id: 9,
          musicAchievementType: "combo",
          musicAchievementTypeValue: "0.5",
          musicDifficultyType: "master",
          resourceBoxId: 2
        },
        {
          id: 8,
          musicAchievementType: "combo",
          musicAchievementTypeValue: "0.25",
          musicDifficultyType: "master",
          resourceBoxId: 1
        }
      ],
      boxes
    );
    expect(result.scoreRank.map((reward) => reward.value)).toEqual(["C", "S"]);
    expect(result.combo.master.map((reward) => reward.value)).toEqual(["0.25", "0.5"]);
    expect(result.combo.master[0].details).toHaveLength(2);
  });

  it("reads dance members in position order and skips empty slots", () => {
    const rows = [
      { musicId: 1, characterId1: 21, characterId3: 0, characterId2: 5, characterId4: 3 },
      { musicId: 2, characterId1: 1 }
    ];
    expect(pickDanceMembers(rows, 1)).toEqual([21, 5, 3]);
    expect(pickDanceMembers(rows, 3)).toEqual([]);
  });
});
