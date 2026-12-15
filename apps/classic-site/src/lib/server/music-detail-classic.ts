// The fields of the master API's music detail that the classic page shows and Reborn's parser
// (`#content/lib/server/music-detail`) leaves out: the title's reading, the song's and each vocal's
// release condition (sentence and `release_cond:` key) and each vocal's type key.
import { getMusicsByRegionByIdDetail } from "@platform/sekai-master-api-sdk";
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import { releaseConditionContentKey, type ContentKeyRef } from "#classic/content-translation.js";

export type MusicReleaseCondition = {
  /** How it is unlocked, in the region's language. */
  sentence: string | null;
  /** The content key for that sentence (`release_cond:...`). */
  key: ContentKeyRef | null;
};

export type MusicVocalClassicFields = MusicReleaseCondition & {
  /** The game's vocal type key (`sekai`, `original_song`, `virtual_singer`, ...). */
  musicVocalType: string | null;
};

export type MusicDetailClassicFields = {
  /** The title's reading (kana on JP). */
  pronunciation: string | null;
  releaseCondition: MusicReleaseCondition;
  /** By vocal id. */
  vocals: Record<string, MusicVocalClassicFields>;
};

export const EMPTY_MUSIC_DETAIL_CLASSIC_FIELDS: MusicDetailClassicFields = {
  pronunciation: null,
  releaseCondition: { sentence: null, key: null },
  vocals: {}
};

type Row = Record<string, unknown>;

const asObject = (value: unknown): Row | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Row) : null;
const asText = (value: unknown): string | null =>
  typeof value === "string" && value.trim().length > 0 ? value : null;
const asNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const asId = (value: unknown): string | null =>
  typeof value === "number" && Number.isFinite(value) ? String(value) : asText(value);

/** The sentence and classic key of an embedded release condition object. */
export const parseReleaseCondition = (value: unknown): MusicReleaseCondition => {
  const condition = asObject(value);
  if (!condition) return { sentence: asText(value), key: null };
  return {
    sentence: asText(condition.sentence),
    key: releaseConditionContentKey({
      id: asNumber(condition.id),
      releaseConditionType: asText(condition.releaseConditionType),
      releaseConditionTypeId: asNumber(condition.releaseConditionTypeId),
      releaseConditionTypeLevel: asNumber(condition.releaseConditionTypeLevel),
      releaseConditionTypeQuantity: asNumber(condition.releaseConditionTypeQuantity)
    })
  };
};

/** The classic-only fields of a music detail payload (`{ music, vocals, ... }`). */
export const parseMusicDetailClassicFields = (payload: unknown): MusicDetailClassicFields => {
  const root = asObject(payload);
  const music = asObject(root?.music);
  if (!root || !music) return EMPTY_MUSIC_DETAIL_CLASSIC_FIELDS;
  const vocals: Record<string, MusicVocalClassicFields> = {};
  for (const entry of Array.isArray(root.vocals) ? root.vocals : []) {
    const vocal = asObject(entry);
    const id = asId(vocal?.id ?? vocal?.musicVocalId);
    if (!vocal || !id) continue;
    vocals[id] = {
      musicVocalType: asText(vocal.musicVocalType),
      ...parseReleaseCondition(vocal.releaseCondition)
    };
  }
  return {
    pronunciation: asText(music.pronunciation),
    releaseCondition: parseReleaseCondition(music.releaseCondition),
    vocals
  };
};

/** Never rejects: a failed request gives the empty fields. */
export const fetchMusicDetailClassicFields = async (
  baseUrl: string,
  region: SupportedRegion,
  musicId: string,
  spoiler: boolean
): Promise<MusicDetailClassicFields> => {
  try {
    const response = await getMusicsByRegionByIdDetail({
      baseUrl,
      path: { region, id: musicId },
      query: { spoiler }
    });
    return response.error
      ? EMPTY_MUSIC_DETAIL_CLASSIC_FIELDS
      : parseMusicDetailClassicFields(response.data);
  } catch {
    return EMPTY_MUSIC_DETAIL_CLASSIC_FIELDS;
  }
};
