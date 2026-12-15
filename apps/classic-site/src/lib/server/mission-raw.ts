// Mission and reward tables the master API does not serve, read raw. `resourceBoxes` is tens of
// megabytes, so it is read once an hour per region and reduced to the `mission_reward` and
// `bonds_reward` boxes. Every reader returns `null` when the source is down. A mission list
// whose rewards could not be read is a failed load: it is not kept, so the next request retries.
import type { Honor } from "#content/lib/domain/honor.js";
import type { MissionResourceBoxDetail } from "#content/lib/domain/mission.js";
import { fetchHonorIndex, cachedValue, type HonorIndex } from "./honor-index";
import {
  fetchRawMasterTable,
  getRawMasterTableUrl,
  isRawMasterRegion,
  type RawMasterRegion
} from "./master-db-raw";

const RESOURCE_BOX_PURPOSES = new Set(["mission_reward", "bonds_reward"]);
const RESOURCE_BOX_TIMEOUT_MS = 90_000;

type RawResourceBoxDetail = {
  resourceBoxPurpose?: string;
  resourceBoxId?: number;
  seq?: number;
  resourceType?: string;
  resourceId?: number;
  resourceLevel?: number;
  resourceQuantity?: number;
};
type RawResourceBox = {
  resourceBoxPurpose?: string;
  id?: number;
  details?: RawResourceBoxDetail[];
};

/** Reward box details by `{purpose}:{id}`. */
export type ResourceBoxIndex = Map<string, MissionResourceBoxDetail[]>;

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const str = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

const toDetail = (detail: RawResourceBoxDetail): MissionResourceBoxDetail => ({
  resourceBoxId: num(detail.resourceBoxId),
  resourceBoxPurpose: str(detail.resourceBoxPurpose),
  resourceId: num(detail.resourceId),
  resourceLevel: num(detail.resourceLevel),
  resourceQuantity: num(detail.resourceQuantity),
  resourceType: str(detail.resourceType),
  seq: num(detail.seq)
});

const asRegion = (region: string): RawMasterRegion | null =>
  isRawMasterRegion(region) ? region : null;

export const fetchResourceBoxIndex = (region: string): Promise<ResourceBoxIndex | null> => {
  const rawRegion = asRegion(region);
  if (!rawRegion) return Promise.resolve(null);
  return cachedValue(`resource-boxes:${rawRegion}`, async () => {
    const response = await fetch(getRawMasterTableUrl(rawRegion, "resourceBoxes"), {
      signal: AbortSignal.timeout(RESOURCE_BOX_TIMEOUT_MS)
    });
    if (!response.ok) throw new Error("Failed to load resource boxes.");
    const rows = (await response.json()) as unknown;
    if (!Array.isArray(rows)) throw new TypeError("Resource boxes are not a list.");
    const index: ResourceBoxIndex = new Map();
    for (const row of rows as RawResourceBox[]) {
      if (!row || !RESOURCE_BOX_PURPOSES.has(row.resourceBoxPurpose ?? "")) continue;
      if (typeof row.id !== "number") continue;
      index.set(
        `${row.resourceBoxPurpose}:${row.id}`,
        (row.details ?? []).map(toDetail).sort((left, right) => (left.seq ?? 0) - (right.seq ?? 0))
      );
    }
    return index;
  }).catch(() => null);
};

type GachaTicketRow = { id?: number; name?: string; assetbundleName?: string };

const fetchGachaTickets = async (
  region: RawMasterRegion
): Promise<Map<number, { name: string | null; assetbundleName: string | null }>> => {
  const rows = (await fetchRawMasterTable<GachaTicketRow>(region, "gachaTickets")) ?? [];
  return new Map(
    rows.flatMap((row) =>
      typeof row.id === "number"
        ? [[row.id, { name: str(row.name), assetbundleName: str(row.assetbundleName) }]]
        : []
    )
  );
};

/** Names, icons and title rarities for the details of reward boxes. */
const enrichDetails = (
  details: MissionResourceBoxDetail[],
  honors: HonorIndex | null,
  tickets: Map<number, { name: string | null; assetbundleName: string | null }>
): MissionResourceBoxDetail[] =>
  details.map((detail) => {
    if (detail.resourceType === "honor" && detail.resourceId !== null) {
      const honor = honors?.byId.get(detail.resourceId);
      return honor
        ? { ...detail, resourceName: honor.name, resourceRarity: honor.honorRarity }
        : detail;
    }
    if (detail.resourceType === "gacha_ticket" && detail.resourceId !== null) {
      const ticket = tickets.get(detail.resourceId);
      return ticket
        ? {
            ...detail,
            resourceName: ticket.name,
            resourceAssetbundleName: ticket.assetbundleName
          }
        : detail;
    }
    return detail;
  });

type RawMissionReward = { resourceBoxId?: number };

type RawHonorMission = {
  id?: number;
  seq?: number;
  honorMissionType?: string;
  requirement?: number;
  sentence?: string;
  rewards?: RawMissionReward[];
};

type RawBeginnerMission = {
  id?: number;
  seq?: number;
  beginnerMissionType?: string;
  beginnerMissionCategory?: string;
  requirement?: number;
  sentence?: string;
  rewards?: RawMissionReward[];
};

/** A title mission with its reward items and, for a title reward, the title itself. */
export type HonorMissionItem = {
  id: number;
  seq: number;
  honorMissionType: string;
  requirement: number | null;
  sentence: string;
  rewards: MissionResourceBoxDetail[];
  honor: Honor | null;
};

/** A beginner mission with its reward items. */
export type BeginnerMissionItem = {
  id: number;
  seq: number;
  beginnerMissionType: string;
  beginnerMissionCategory: string | null;
  requirement: number | null;
  sentence: string;
  rewards: MissionResourceBoxDetail[];
};

const rewardDetails = (
  rewards: RawMissionReward[] | undefined,
  boxes: ResourceBoxIndex | null
): MissionResourceBoxDetail[] =>
  (rewards ?? []).flatMap((reward) =>
    typeof reward.resourceBoxId === "number"
      ? (boxes?.get(`mission_reward:${reward.resourceBoxId}`) ?? [])
      : []
  );

export const fetchHonorMissions = (
  baseUrl: string,
  region: string
): Promise<HonorMissionItem[] | null> => {
  const rawRegion = asRegion(region);
  if (!rawRegion) return Promise.resolve(null);
  return cachedValue(`honor-missions:${baseUrl}:${rawRegion}`, async () => {
    const [rows, boxes, honors, tickets] = await Promise.all([
      fetchRawMasterTable<RawHonorMission>(rawRegion, "honorMissions"),
      fetchResourceBoxIndex(rawRegion),
      fetchHonorIndex(baseUrl, rawRegion).catch(() => null),
      fetchGachaTickets(rawRegion)
    ]);
    if (!rows || !boxes || !honors) throw new Error("Title missions are unavailable.");
    return rows.flatMap((row): HonorMissionItem[] => {
      if (typeof row.id !== "number") return [];
      const rewards = enrichDetails(rewardDetails(row.rewards, boxes), honors, tickets);
      const honorId = rewards.find((detail) => detail.resourceType === "honor")?.resourceId;
      return [
        {
          id: row.id,
          seq: num(row.seq) ?? row.id,
          honorMissionType: str(row.honorMissionType) ?? "",
          requirement: num(row.requirement),
          sentence: str(row.sentence) ?? "",
          rewards,
          honor:
            honorId === null || honorId === undefined ? null : (honors?.byId.get(honorId) ?? null)
        }
      ];
    });
  }).catch(() => null);
};

export const fetchBeginnerMissions = (
  baseUrl: string,
  region: string
): Promise<BeginnerMissionItem[] | null> => {
  const rawRegion = asRegion(region);
  if (!rawRegion) return Promise.resolve(null);
  return cachedValue(`beginner-missions:${baseUrl}:${rawRegion}`, async () => {
    const [rows, boxes, tickets] = await Promise.all([
      fetchRawMasterTable<RawBeginnerMission>(rawRegion, "beginnerMissions"),
      fetchResourceBoxIndex(rawRegion),
      fetchGachaTickets(rawRegion)
    ]);
    if (!rows || !boxes) throw new Error("Beginner missions are unavailable.");
    return rows.flatMap((row): BeginnerMissionItem[] =>
      typeof row.id === "number"
        ? [
            {
              id: row.id,
              seq: num(row.seq) ?? row.id,
              beginnerMissionType: str(row.beginnerMissionType) ?? "",
              beginnerMissionCategory: str(row.beginnerMissionCategory),
              requirement: num(row.requirement),
              sentence: str(row.sentence) ?? "",
              rewards: enrichDetails(rewardDetails(row.rewards, boxes), null, tickets)
            }
          ]
        : []
    );
  }).catch(() => null);
};

type RawBondsReward = {
  id?: number;
  bondsGroupId?: number;
  rank?: number;
  seq?: number;
  bondsRewardType?: string;
  resourceBoxId?: number;
  description?: string;
};

/** One Kizuna rank reward of a character pair. */
export type BondsRankReward = {
  id: number;
  rank: number;
  bondsRewardType: string | null;
  description: string | null;
  rewards: MissionResourceBoxDetail[];
  /**
   * A cut-in voice reward's clips: the asset bundle names of each
   * matching `ingameCutinCharacters` row, first and second voice, for `live/voice/cutin/<name>`.
   */
  cutInVoices: string[];
};

type RawReleaseCondition = {
  id?: number;
  releaseConditionType?: string;
  releaseConditionTypeId?: number;
  releaseConditionTypeLevel?: number;
};

type RawIngameCutinCharacter = {
  id?: number;
  assetbundleName1?: string;
  assetbundleName2?: string;
  releaseConditionId?: number;
};

type RawBondsHonorWord = { id?: number; name?: string; assetbundleName?: string };

/** The cut-in voice bundles unlocked at one Kizuna rank of one pair. */
export const findBondsCutInVoices = (
  bondsGroupId: number,
  rank: number,
  conditions: readonly RawReleaseCondition[],
  cutins: readonly RawIngameCutinCharacter[]
): string[] => {
  const conditionId = conditions.find(
    (condition) =>
      condition.releaseConditionType === "bonds_rank" &&
      condition.releaseConditionTypeId === bondsGroupId &&
      condition.releaseConditionTypeLevel === rank
  )?.id;
  if (conditionId === undefined) return [];
  return cutins
    .filter((cutin) => cutin.releaseConditionId === conditionId)
    .flatMap((cutin) => [cutin.assetbundleName1, cutin.assetbundleName2])
    .filter((name): name is string => typeof name === "string" && name.length > 0);
};

/**
 * The Kizuna rank rewards of one pair, or null when the rewards or their boxes could not be read
 * (nothing is kept, so the next request reads them again).
 */
export const fetchBondsRankRewards = async (
  baseUrl: string,
  region: string,
  bondsGroupId: number
): Promise<BondsRankReward[] | null> => {
  const rawRegion = asRegion(region);
  if (!rawRegion) return null;
  const [rows, boxes, honors, tickets, conditions, cutins, words] = await Promise.all([
    fetchRawMasterTable<RawBondsReward>(rawRegion, "bondsRewards"),
    fetchResourceBoxIndex(rawRegion),
    fetchHonorIndex(baseUrl, rawRegion).catch(() => null),
    fetchGachaTickets(rawRegion),
    fetchRawMasterTable<RawReleaseCondition>(rawRegion, "releaseConditions"),
    fetchRawMasterTable<RawIngameCutinCharacter>(rawRegion, "ingameCutinCharacters"),
    fetchRawMasterTable<RawBondsHonorWord>(rawRegion, "bondsHonorWords")
  ]);
  if (!rows || !boxes) return null;
  // A Kizuna word reward is drawn from its bundle.
  const wordById = new Map(
    (words ?? []).flatMap((word) => (typeof word.id === "number" ? [[word.id, word] as const] : []))
  );
  const withWords = (details: MissionResourceBoxDetail[]): MissionResourceBoxDetail[] =>
    details.map((detail) => {
      if (detail.resourceType !== "bonds_honor_word" || detail.resourceId === null) return detail;
      const word = wordById.get(detail.resourceId);
      return word
        ? {
            ...detail,
            resourceName: str(word.name) ?? detail.resourceName,
            resourceAssetbundleName: str(word.assetbundleName) ?? detail.resourceAssetbundleName
          }
        : detail;
    });
  return rows
    .filter((row) => row.bondsGroupId === bondsGroupId && typeof row.rank === "number")
    .sort((left, right) => (left.rank ?? 0) - (right.rank ?? 0))
    .map((row) => ({
      id: row.id ?? row.rank ?? 0,
      rank: row.rank ?? 0,
      bondsRewardType: str(row.bondsRewardType),
      description: str(row.description),
      rewards:
        row.bondsRewardType === "resource" && typeof row.resourceBoxId === "number"
          ? withWords(
              enrichDetails(boxes.get(`bonds_reward:${row.resourceBoxId}`) ?? [], honors, tickets)
            )
          : [],
      cutInVoices:
        row.bondsRewardType === "cut_in_voice"
          ? findBondsCutInVoices(bondsGroupId, row.rank ?? 0, conditions ?? [], cutins ?? [])
          : []
    }));
};
