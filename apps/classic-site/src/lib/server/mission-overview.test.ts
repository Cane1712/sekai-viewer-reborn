import { describe, expect, it } from "vitest";
import type { Mission } from "#content/lib/domain/mission.js";
import { missionRewardDetails } from "./mission-overview";

const mission = (rewards: Mission["rewards"]): Mission => ({
  id: 1,
  family: "storyMissions",
  characterId: null,
  characterMissionType: null,
  eventId: null,
  isAchievementMission: null,
  normalMissionType: null,
  parameterGroup: null,
  parameterGroupId: null,
  progressSentence: null,
  requirement: 5,
  resourceBoxId: null,
  rewards,
  sentence: null,
  seq: null,
  storyMissionType: null
});

const reward = (patch: Partial<Mission["rewards"][number]>): Mission["rewards"][number] => ({
  id: 1,
  missionId: 1,
  missionType: null,
  resourceBox: null,
  resourceBoxId: null,
  resourceBoxIds: [],
  resourceBoxPurpose: null,
  resourceId: null,
  resourceLevel: null,
  resourceQuantity: null,
  resourceType: null,
  seq: null,
  status: null,
  ...patch
});

describe("missionRewardDetails", () => {
  it("uses the resource box items when the reward has them", () => {
    const detail = {
      resourceBoxId: 9,
      resourceBoxPurpose: null,
      resourceId: null,
      resourceLevel: null,
      resourceQuantity: 100,
      resourceType: "jewel",
      seq: 1
    };
    const box = { id: 9, resourceBoxPurpose: null, resourceBoxType: null, details: [detail] };
    expect(missionRewardDetails(mission([reward({ resourceBox: box })]))).toEqual([detail]);
  });

  it("falls back to the reward itself and skips rewards without a type", () => {
    expect(
      missionRewardDetails(
        mission([reward({ resourceType: "coin", resourceQuantity: 50 }), reward({})])
      )
    ).toEqual([
      {
        resourceBoxId: null,
        resourceBoxPurpose: null,
        resourceId: null,
        resourceLevel: null,
        resourceQuantity: 50,
        resourceType: "coin",
        seq: null
      }
    ]);
  });
});
