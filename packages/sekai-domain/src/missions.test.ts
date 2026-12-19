import { describe, expect, it } from "vitest";
import { isMissionFamily, rewardIconPath, toMission, toRewardItems } from "./index.js";

// Shapes as the master API answers (JP, 2026-12-16).
describe("missions", () => {
  it("reads a normal mission with its reward", () => {
    expect(
      toMission(
        {
          id: 16,
          seq: 50,
          sentence: "ライブを3回クリアしよう。",
          requirement: 3,
          normalMissionType: "live_clear",
          rewards: [
            {
              resourceBox: {
                details: [
                  {
                    seq: 1,
                    resourceType: "material",
                    resourceId: 13,
                    resourceQuantity: 10,
                    resourceName: "ミュージックカード"
                  }
                ]
              }
            }
          ]
        },
        "normalMissions"
      )
    ).toEqual({
      id: 16,
      family: "normalMissions",
      seq: 50,
      sentence: "ライブを3回クリアしよう。",
      requirement: 3,
      missionType: "live_clear",
      characterId: null,
      rewards: [
        {
          resourceType: "material",
          resourceId: 13,
          quantity: 10,
          name: "ミュージックカード",
          assetBundleName: null
        }
      ],
      levels: null
    });
  });

  it("reads a character mission's ladder and leaves its target open", () => {
    const mission = toMission(
      {
        id: 1001,
        sentence: "｢星乃一歌｣をリーダーにしてライブを{requirement}回クリアしよう。",
        characterId: 1,
        characterMissionType: "play_live",
        parameterGroup: {
          totalLevels: 160,
          previewLevels: [{ seq: 1, requirement: 10 }],
          lastLevel: { seq: 160, requirement: 60000 }
        }
      },
      "characterMissionV2s"
    );
    expect(mission).toMatchObject({
      sentence: "｢星乃一歌｣をリーダーにしてライブを…回クリアしよう。",
      characterId: 1,
      missionType: "play_live",
      levels: {
        total: 160,
        first: { level: 1, requirement: 10 },
        last: { level: 160, requirement: 60000 }
      }
    });
    expect(toMission({ sentence: "no id" }, "normalMissions")).toBeNull();
    expect(isMissionFamily("storyMissions")).toBe(true);
    expect(isMissionFamily("eventMissions")).toBe(false);
  });

  it("orders reward items and finds their icons", () => {
    const items = toRewardItems({
      details: [
        { seq: 2, resourceType: "material", resourceId: 284, resourceQuantity: 1 },
        {
          seq: 1,
          resourceType: "gacha_ticket",
          resourceId: 17,
          resourceQuantity: 1,
          resourceAssetbundleName: "mission_gacha_ticket"
        },
        { seq: 3, resourceQuantity: 1 }
      ]
    });
    expect(items.map((item) => item.resourceType)).toEqual(["gacha_ticket", "material"]);
    expect(items.map(rewardIconPath)).toEqual([
      { path: "thumbnail/gacha_ticket/mission_gacha_ticket.webp", jpOnly: false },
      { path: "thumbnail/material/material284.webp", jpOnly: false }
    ]);
    expect(
      rewardIconPath({
        resourceType: "mysekai_tool",
        resourceId: 5,
        quantity: 1,
        name: null,
        assetBundleName: "pickax0005"
      })
    ).toEqual({ path: "mysekai/thumbnail/tool/pickax0005.webp", jpOnly: true });
    expect(
      rewardIconPath({
        resourceType: "honor",
        resourceId: 5,
        quantity: 1,
        name: null,
        assetBundleName: null
      })
    ).toBeNull();
  });
});
