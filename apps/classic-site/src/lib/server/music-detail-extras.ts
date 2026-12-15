// Music detail data the master API leaves out, from raw master tables. Each part degrades to
// empty when its table cannot be read; only this song's rows reach the browser.
import { getEventsByRegionById } from "@platform/sekai-master-api-sdk";
import { releaseConditionContentKey, type ContentKeyRef } from "#classic/content-translation.js";
import type { MissionResourceBoxDetail } from "#content/lib/domain/mission.js";
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import {
  fetchRawMasterTable,
  getRawMasterTableUrl,
  isRawMasterRegion,
  type RawMasterRegion
} from "#classic/server/master-db-raw.js";

export type MusicAchievementReward = {
  /** `C`, `B`, `A`, `S` for score rank rewards; the combo share (`0.25`) for combo rewards. */
  value: string;
  details: MissionResourceBoxDetail[];
};

export type MusicDetailExtras = {
  /** Score rank rewards in rank order (C, B, A, S); the same for every song. */
  scoreRank: MusicAchievementReward[];
  /** Combo rewards by difficulty, in combo share order. */
  combo: Record<string, MusicAchievementReward[]>;
  /** Dance member character ids in position order; empty when the song has none listed. */
  danceMembers: number[];
  /** Release condition sentences by difficulty, for the difficulties that have one. */
  difficultyReleaseConditions: Record<string, string>;
  /** Content keys for those sentences (`release_cond:...`), by difficulty. */
  difficultyReleaseConditionKeys?: Record<string, ContentKeyRef>;
  /** The event the song was added with, if any. */
  event: { id: number; name: string | null } | null;
};

export const EMPTY_MUSIC_DETAIL_EXTRAS: MusicDetailExtras = {
  scoreRank: [],
  combo: {},
  danceMembers: [],
  difficultyReleaseConditions: {},
  event: null
};

type Row = Record<string, unknown>;

const toInteger = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) ? value : null;
const toText = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value : null;
const asRows = (rows: readonly unknown[] | null): Row[] =>
  (rows ?? []).filter((row): row is Row => row !== null && typeof row === "object");

// The resource box table is tens of megabytes; only the music achievement boxes are kept, per
// region, for an hour.
const ACHIEVEMENT_BOX_TTL_MS = 60 * 60 * 1000;
const achievementBoxCache = new Map<
  RawMasterRegion,
  { expiresAt: number; boxes: Promise<Map<number, MissionResourceBoxDetail[]> | null> }
>();

const toResourceDetail = (detail: Row): MissionResourceBoxDetail => ({
  resourceBoxId: toInteger(detail.resourceBoxId),
  resourceBoxPurpose: toText(detail.resourceBoxPurpose),
  resourceId: toInteger(detail.resourceId),
  resourceLevel: toInteger(detail.resourceLevel),
  resourceQuantity: toInteger(detail.resourceQuantity),
  resourceType: toText(detail.resourceType),
  seq: toInteger(detail.seq)
});

/** Music achievement resource boxes (id to items) from raw `resourceBoxes` rows. */
export const pickAchievementBoxes = (
  rows: readonly unknown[]
): Map<number, MissionResourceBoxDetail[]> => {
  const boxes = new Map<number, MissionResourceBoxDetail[]>();
  for (const row of asRows(rows)) {
    if (row.resourceBoxPurpose !== "music_achievement") continue;
    const id = toInteger(row.id);
    if (id === null) continue;
    const details = Array.isArray(row.details) ? asRows(row.details) : [];
    boxes.set(
      id,
      details.map(toResourceDetail).sort((left, right) => (left.seq ?? 0) - (right.seq ?? 0))
    );
  }
  return boxes;
};

const fetchAchievementBoxes = (
  region: RawMasterRegion,
  fetchFn: typeof fetch = fetch
): Promise<Map<number, MissionResourceBoxDetail[]> | null> => {
  const now = Date.now();
  const cached = achievementBoxCache.get(region);
  if (cached && cached.expiresAt > now) return cached.boxes;
  const boxes = (async () => {
    try {
      const response = await fetchFn(getRawMasterTableUrl(region, "resourceBoxes"), {
        signal: AbortSignal.timeout(30_000)
      });
      if (!response.ok) return null;
      const body: unknown = await response.json();
      return Array.isArray(body) ? pickAchievementBoxes(body) : null;
    } catch {
      return null;
    }
  })();
  achievementBoxCache.set(region, { expiresAt: now + ACHIEVEMENT_BOX_TTL_MS, boxes });
  // A failure is retried after a minute rather than an hour.
  void boxes.then((result) => {
    if (!result && achievementBoxCache.get(region)?.boxes === boxes) {
      achievementBoxCache.set(region, { expiresAt: Date.now() + 60_000, boxes });
    }
  });
  return boxes;
};

const SCORE_RANKS = ["RANK_C", "RANK_B", "RANK_A", "RANK_S"];

/** Score rank and combo rewards from raw `musicAchievements` rows and the achievement boxes. */
export const buildMusicAchievements = (
  rows: readonly unknown[],
  boxes: ReadonlyMap<number, MissionResourceBoxDetail[]>
): Pick<MusicDetailExtras, "scoreRank" | "combo"> => {
  const scoreRank: MusicAchievementReward[] = [];
  const combo: Record<string, MusicAchievementReward[]> = {};
  const achievements = asRows(rows).sort(
    (left, right) => (toInteger(left.id) ?? 0) - (toInteger(right.id) ?? 0)
  );
  for (const achievement of achievements) {
    const value = toText(achievement.musicAchievementTypeValue);
    const boxId = toInteger(achievement.resourceBoxId);
    if (!value || boxId === null) continue;
    const details = boxes.get(boxId) ?? [];
    if (achievement.musicAchievementType === "score_rank" && SCORE_RANKS.includes(value)) {
      scoreRank.push({ value: value.slice("RANK_".length), details });
    } else if (achievement.musicAchievementType === "combo") {
      const difficulty = toText(achievement.musicDifficultyType);
      if (!difficulty) continue;
      (combo[difficulty] ??= []).push({ value, details });
    }
  }
  scoreRank.sort(
    (left, right) =>
      SCORE_RANKS.indexOf(`RANK_${left.value}`) - SCORE_RANKS.indexOf(`RANK_${right.value}`)
  );
  for (const list of Object.values(combo)) list.sort((a, b) => Number(a.value) - Number(b.value));
  return { scoreRank, combo };
};

/** The dance member character ids of one song from raw `musicDanceMembers` rows. */
export const pickDanceMembers = (rows: readonly unknown[], musicId: number): number[] => {
  const row = asRows(rows).find((entry) => toInteger(entry.musicId) === musicId);
  if (!row) return [];
  return Object.keys(row)
    .filter((key) => key.startsWith("characterId"))
    .sort((left, right) => Number(left.slice(11)) - Number(right.slice(11)))
    .map((key) => toInteger(row[key]))
    .filter((id): id is number => id !== null && id > 0);
};

type DifficultyReleaseConditions = {
  sentences: Record<string, string>;
  keys: Record<string, ContentKeyRef>;
};

const loadDifficultyReleaseConditions = async (
  region: RawMasterRegion,
  musicId: number
): Promise<DifficultyReleaseConditions> => {
  const difficulties = asRows(await fetchRawMasterTable(region, "musicDifficulties")).filter(
    (row) => toInteger(row.musicId) === musicId && toInteger(row.releaseConditionId) !== null
  );
  if (difficulties.length === 0) return { sentences: {}, keys: {} };
  const conditions = new Map(
    asRows(await fetchRawMasterTable(region, "releaseConditions")).map((condition) => [
      toInteger(condition.id),
      condition
    ])
  );
  const sentences: Record<string, string> = {};
  const keys: Record<string, ContentKeyRef> = {};
  for (const row of difficulties) {
    const difficulty = toText(row.musicDifficulty);
    const condition = conditions.get(toInteger(row.releaseConditionId));
    const sentence = condition ? toText(condition.sentence) : null;
    if (!difficulty || !condition || !sentence) continue;
    sentences[difficulty] = sentence;
    const key = releaseConditionContentKey({
      id: toInteger(condition.id),
      releaseConditionType: toText(condition.releaseConditionType),
      releaseConditionTypeId: toInteger(condition.releaseConditionTypeId),
      releaseConditionTypeLevel: toInteger(condition.releaseConditionTypeLevel),
      releaseConditionTypeQuantity: toInteger(condition.releaseConditionTypeQuantity)
    });
    if (key) keys[difficulty] = key;
  }
  return { sentences, keys };
};

const loadEvent = async (
  baseUrl: string,
  region: RawMasterRegion,
  musicId: number
): Promise<MusicDetailExtras["event"]> => {
  const link = asRows(await fetchRawMasterTable(region, "eventMusics"))
    .filter((row) => toInteger(row.musicId) === musicId)
    .sort((left, right) => (toInteger(left.eventId) ?? 0) - (toInteger(right.eventId) ?? 0))[0];
  const eventId = toInteger(link?.eventId);
  if (eventId === null) return null;
  try {
    const response = await getEventsByRegionById({
      baseUrl,
      path: { region, id: String(eventId) }
    });
    const event = response.data as Row | undefined;
    return { id: eventId, name: response.error ? null : toText(event?.name) };
  } catch {
    return { id: eventId, name: null };
  }
};

/** Everything above for one song; each part falls back to empty on its own. */
export const fetchMusicDetailExtras = async (
  baseUrl: string,
  region: SupportedRegion,
  musicId: string
): Promise<MusicDetailExtras> => {
  const id = Number(musicId);
  if (!isRawMasterRegion(region) || !Number.isSafeInteger(id)) return EMPTY_MUSIC_DETAIL_EXTRAS;

  const [achievements, danceMembers, difficultyReleaseConditions, event] = await Promise.all([
    Promise.all([fetchRawMasterTable(region, "musicAchievements"), fetchAchievementBoxes(region)])
      .then(([rows, boxes]) => buildMusicAchievements(rows ?? [], boxes ?? new Map()))
      .catch(() => ({ scoreRank: [], combo: {} })),
    fetchRawMasterTable(region, "musicDanceMembers")
      .then((rows) => pickDanceMembers(rows ?? [], id))
      .catch(() => []),
    loadDifficultyReleaseConditions(region, id).catch((): DifficultyReleaseConditions => ({
      sentences: {},
      keys: {}
    })),
    loadEvent(baseUrl, region, id).catch(() => null)
  ]);

  return {
    ...achievements,
    danceMembers,
    difficultyReleaseConditions: difficultyReleaseConditions.sentences,
    difficultyReleaseConditionKeys: difficultyReleaseConditions.keys,
    event
  };
};
