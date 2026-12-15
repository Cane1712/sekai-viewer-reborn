// Card page data the card detail endpoint does not include. Each part degrades to empty on its
// own when its source cannot be read.
import {
  getCharacterRanksByRegionList,
  getMusicsByRegionById
} from "@platform/sekai-master-api-sdk";
import type { CardDetail, CardDetailSkill } from "#content/lib/domain/card-detail.js";
import { parseCardDetail } from "#content/lib/server/card-detail.js";
import {
  fetchCardCutInMusicId,
  fetchCardEpisodeItems,
  fetchCardMasterLessonRewards,
  fetchCardMasterLessons,
  fetchCardRawExtras,
  fetchCardRewardBoxes,
  fetchMaterialNames,
  fetchRawSkill,
  type CardEpisodeItems,
  type CardRewardDetail
} from "./card-raw";

export type CardRewardItem = CardRewardDetail & { resourceName: string | null };

export type CardMasterRankLesson = {
  masterRank: number;
  /** Bonus for each of the three parameters at this rank alone. */
  power: [number, number, number];
  /** The materials this card needs for the rank (filtered by unit and character). */
  costs: { resourceId: number; quantity: number; name: string | null }[];
};

export type CardDetailExtras = {
  trainedSkill: CardDetailSkill | null;
  masterLessons: CardMasterRankLesson[];
  /** Master rank → reward items. */
  masterLessonRewards: Record<number, CardRewardItem[]>;
  /** Reward box id → items. */
  episodeRewards: Record<number, CardRewardItem[]>;
  /** Side story id → its release costs and reward boxes (the detail endpoint lists neither). */
  episodeItems: Record<string, CardEpisodeItems>;
  /** Material id → name, for the side story costs. */
  materialNames: Record<number, string>;
  cutInMusic: { id: number; title: string } | null;
  maxCharacterRank: number;
};

const settle = async <T>(promise: Promise<T>, fallback: T): Promise<T> => {
  try {
    return await promise;
  } catch {
    return fallback;
  }
};

/**
 * A raw `skills` row in the detail page's skill shape, read by the shared card parser from a
 * card that holds only this skill.
 */
const parseSkillRow = (
  row: Record<string, unknown>,
  maxSkillLevel: number,
  name: string | null
): CardDetailSkill | null =>
  parseCardDetail({
    id: 0,
    cardSkillName: name,
    cardRarity: { maxSkillLevel },
    skill: row
  })?.skill ?? null;

const fetchMaxCharacterRank = async (
  baseUrl: string,
  region: string,
  characterId: number
): Promise<number> => {
  const response = await getCharacterRanksByRegionList({
    baseUrl,
    path: { region },
    query: { character_id: characterId, page: 1, page_size: 1 }
  });
  const total = (response.data as { pagination?: { total?: unknown } } | undefined)?.pagination
    ?.total;
  return typeof total === "number" && total > 0 ? total : 1;
};

const fetchMusicTitle = async (
  baseUrl: string,
  region: string,
  musicId: number
): Promise<{ id: number; title: string } | null> => {
  const response = await getMusicsByRegionById({
    baseUrl,
    path: { region, id: String(musicId) }
  });
  const title = (response.data as { title?: unknown } | undefined)?.title;
  return typeof title === "string" ? { id: musicId, title } : null;
};

export const fetchCardDetailExtras = async ({
  baseUrl,
  region,
  card
}: {
  baseUrl: string;
  region: string;
  card: CardDetail;
}): Promise<CardDetailExtras> => {
  const cardId = Number(card.id);
  const characterId = card.character?.id ?? null;
  const characterUnit = card.character?.unit ?? null;
  // The unit for costume thumbnails: the support unit, else the character's own unit.
  const rewardUnit =
    card.supportUnit && card.supportUnit !== "none" ? card.supportUnit : characterUnit;
  const [rawExtras, lessons, lessonRewards, episodeItems, cutInMusicId, maxCharacterRank] =
    await Promise.all([
      settle(fetchCardRawExtras(region), null),
      settle(fetchCardMasterLessons(region, card.rarityType ?? ""), []),
      settle(fetchCardMasterLessonRewards(region, cardId), []),
      settle(fetchCardEpisodeItems(region, cardId), {}),
      settle(fetchCardCutInMusicId(region, cardId), null),
      characterId === null
        ? Promise.resolve(1)
        : settle(fetchMaxCharacterRank(baseUrl, region, characterId), 1)
    ]);
  const episodeBoxIds = [
    ...new Set(Object.values(episodeItems).flatMap((items) => items.rewardBoxIds))
  ];

  const extra = rawExtras?.get(cardId) ?? null;
  const [trainedSkillRow, lessonBoxes, episodeBoxes, cutInMusic] = await Promise.all([
    extra?.specialTrainingSkillId
      ? settle(fetchRawSkill(region, extra.specialTrainingSkillId), null)
      : Promise.resolve(null),
    settle(
      fetchCardRewardBoxes(
        region,
        "master_lesson_reward",
        lessonRewards.map((reward) => reward.resourceBoxId),
        rewardUnit
      ),
      {}
    ),
    settle(fetchCardRewardBoxes(region, "episode_reward", episodeBoxIds, rewardUnit), {}),
    cutInMusicId === null
      ? Promise.resolve(null)
      : settle(fetchMusicTitle(baseUrl, region, cutInMusicId), null)
  ]);

  const masterLessons = lessons.map((lesson) => ({
    masterRank: lesson.masterRank,
    power: lesson.power,
    costs: lesson.costs
      .filter(
        (cost) =>
          (!cost.unit || cost.unit === card.supportUnit || cost.unit === characterUnit) &&
          (!cost.characterId || cost.characterId === characterId)
      )
      .map((cost) => ({ resourceId: cost.resourceId, quantity: cost.quantity, name: null }))
  }));

  const rewardDetails = [
    ...Object.values(episodeBoxes).flat(),
    ...Object.values(lessonBoxes).flat()
  ];
  const materialIds = [
    ...new Set([
      ...masterLessons.flatMap((lesson) => lesson.costs.map((cost) => cost.resourceId)),
      ...Object.values(episodeItems).flatMap((items) => items.costs.map((cost) => cost.resourceId)),
      ...rewardDetails.flatMap((detail) =>
        detail.resourceType === "material" && detail.resourceId !== null ? [detail.resourceId] : []
      )
    ])
  ];
  const materialNames = await settle(fetchMaterialNames(region, materialIds), {});
  const named = (detail: CardRewardDetail): CardRewardItem => ({
    ...detail,
    resourceName:
      detail.resourceType === "material" && detail.resourceId !== null
        ? (materialNames[detail.resourceId] ?? null)
        : null
  });

  return {
    trainedSkill: trainedSkillRow
      ? parseSkillRow(trainedSkillRow, card.maxSkillLevel, extra?.specialTrainingSkillName ?? null)
      : null,
    masterLessons: masterLessons.map((lesson) => ({
      ...lesson,
      costs: lesson.costs.map((cost) => ({ ...cost, name: materialNames[cost.resourceId] ?? null }))
    })),
    masterLessonRewards: Object.fromEntries(
      lessonRewards.map((reward) => [
        reward.masterRank,
        (lessonBoxes[reward.resourceBoxId] ?? []).map(named)
      ])
    ),
    episodeRewards: Object.fromEntries(
      Object.entries(episodeBoxes).map(([id, details]) => [Number(id), details.map(named)])
    ),
    episodeItems,
    materialNames,
    cutInMusic,
    maxCharacterRank
  };
};
