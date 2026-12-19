// Missions (`/missions/{region}/list?family=…`) as the viewer lists them: the target sentence,
// its requirement and rewards. Story missions have no text (only a target and a reward);
// character missions are level ladders (`parameterGroup`) without rewards of their own.
import { num, obj, objs, str } from "./values.js";

export const missionFamilies = ["normalMissions", "characterMissionV2s", "storyMissions"] as const;
export type MissionFamily = (typeof missionFamilies)[number];

export const isMissionFamily = (value: unknown): value is MissionFamily =>
  typeof value === "string" && (missionFamilies as readonly string[]).includes(value);

/** One item of a reward: its resource type, the API's localized name and how many. */
export type RewardItem = {
  readonly resourceType: string;
  readonly resourceId: number | null;
  readonly quantity: number;
  readonly name: string | null;
  readonly assetBundleName: string | null;
};

/** The items of a `resourceBox`, in their order. */
export const toRewardItems = (box: unknown): RewardItem[] =>
  objs(obj(box)?.details)
    .sort((a, b) => (num(a.seq) ?? 0) - (num(b.seq) ?? 0))
    .map((detail) => ({
      resourceType: str(detail.resourceType) ?? "",
      resourceId: num(detail.resourceId),
      quantity: num(detail.resourceQuantity) ?? 1,
      name: str(detail.resourceName),
      assetBundleName: str(detail.resourceAssetbundleName)
    }))
    .filter((item) => item.resourceType !== "");

/**
 * The icon path of a reward item on an asset bucket, or null when it has none this viewer
 * knows. MySekai items exist on the JP bucket only (`jpOnly`); common materials and materials
 * are on every bucket, though some regions miss a few, so the JP bucket is the safe choice.
 */
export const rewardIconPath = (item: RewardItem): { path: string; jpOnly: boolean } | null => {
  switch (item.resourceType) {
    case "coin":
    case "jewel":
    case "virtual_coin":
    case "live_point":
      return { path: `thumbnail/common_material/${item.resourceType}.webp`, jpOnly: false };
    case "paid_jewel":
      return { path: "thumbnail/common_material/jewel.webp", jpOnly: false };
    case "material":
      return item.resourceId === null
        ? null
        : { path: `thumbnail/material/material${item.resourceId}.webp`, jpOnly: false };
    case "gacha_ticket":
      return item.assetBundleName
        ? { path: `thumbnail/gacha_ticket/${item.assetBundleName}.webp`, jpOnly: false }
        : null;
    case "mysekai_material":
      return item.assetBundleName
        ? { path: `mysekai/thumbnail/material/${item.assetBundleName}.webp`, jpOnly: true }
        : null;
    case "mysekai_tool":
      return item.assetBundleName
        ? { path: `mysekai/thumbnail/tool/${item.assetBundleName}.webp`, jpOnly: true }
        : null;
    default:
      return null;
  }
};

export type MissionLevel = { readonly level: number; readonly requirement: number };

export type Mission = {
  readonly id: number;
  readonly family: MissionFamily;
  readonly seq: number | null;
  /** The target, with `{requirement}` filled in ("…" on a level ladder). */
  readonly sentence: string | null;
  readonly requirement: number | null;
  /** `normalMissionType`, `characterMissionType` or `storyMissionType`. */
  readonly missionType: string | null;
  readonly characterId: number | null;
  readonly rewards: RewardItem[];
  /** A character mission's ladder: how many levels, the first and the last. */
  readonly levels: {
    readonly total: number;
    readonly first: MissionLevel | null;
    readonly last: MissionLevel | null;
  } | null;
};

const toLevel = (value: unknown): MissionLevel | null => {
  const raw = obj(value);
  const level = num(raw?.seq);
  const requirement = num(raw?.requirement);
  return level === null || requirement === null ? null : { level, requirement };
};

export const toMission = (value: unknown, family: MissionFamily): Mission | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  const group = obj(raw.parameterGroup);
  const preview = objs(group?.previewLevels ?? group?.levels);
  const requirement = num(raw.requirement);
  const sentence = str(raw.sentence);
  return {
    id,
    family,
    seq: num(raw.seq),
    // A ladder's target grows with each level: "…" stands for it.
    sentence:
      sentence?.replaceAll("{requirement}", requirement === null ? "…" : String(requirement)) ??
      null,
    requirement,
    missionType:
      str(raw.normalMissionType) ?? str(raw.characterMissionType) ?? str(raw.storyMissionType),
    characterId: num(raw.characterId),
    rewards: objs(raw.rewards).flatMap((reward) => toRewardItems(reward.resourceBox)),
    levels: group
      ? {
          total: num(group.totalLevels) ?? preview.length,
          first: toLevel(preview[0]),
          last: toLevel(group.lastLevel)
        }
      : null
  };
};
