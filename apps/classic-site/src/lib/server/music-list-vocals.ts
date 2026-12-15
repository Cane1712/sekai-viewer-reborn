// Who sings each song, from raw tables since the master API's music list carries no vocals.
// Only the rows of the songs on a page are sent to the browser.
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import { fetchRawMasterTable, isRawMasterRegion } from "#classic/server/master-db-raw.js";
import type {
  MusicListEntry,
  MusicListItem,
  MusicListVocal,
  MusicVocalIndex
} from "./music-list-classic.js";

export type OutsideCharacterOption = { id: number; name: string };

type RawVocalCharacter = { characterType?: unknown; characterId?: unknown; seq?: unknown };
type RawVocal = {
  musicId?: unknown;
  seq?: unknown;
  archivePublishedAt?: unknown;
  characters?: unknown;
};
type DatedVocal = { publishedAt: number | null; vocal: MusicListVocal };
type RawOutsideCharacter = { id?: unknown; name?: unknown; seq?: unknown };

const toInteger = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) ? value : null;

const indexCache = new WeakMap<object, Map<string, DatedVocal[]>>();

/** Outside characters (id, name) in their `seq` order; empty when the table is missing. */
export const parseOutsideCharacters = (rows: readonly unknown[] | null): OutsideCharacterOption[] =>
  (rows ?? [])
    .flatMap((row) => {
      const { id, name, seq } = (row ?? {}) as RawOutsideCharacter;
      const parsedId = toInteger(id);
      return parsedId !== null && typeof name === "string" && name.trim()
        ? [{ id: parsedId, name: name.trim(), seq: toInteger(seq) ?? parsedId }]
        : [];
    })
    .sort((left, right) => left.seq - right.seq)
    .map(({ id, name }) => ({ id, name }));

const buildDatedVocalIndex = (
  rows: readonly unknown[],
  outsideCharacters: readonly OutsideCharacterOption[]
): Map<string, DatedVocal[]> => {
  const outsideNames = new Map(outsideCharacters.map((entry) => [entry.id, entry.name]));
  const byMusic = new Map<string, (DatedVocal & { seq: number })[]>();
  for (const row of rows) {
    const { musicId, seq, archivePublishedAt, characters } = (row ?? {}) as RawVocal;
    const id = toInteger(musicId);
    if (id === null) continue;
    const list = Array.isArray(characters) ? (characters as RawVocalCharacter[]) : [];
    const vocal: MusicListVocal = {
      characters: [...list]
        .sort((left, right) => (toInteger(left?.seq) ?? 0) - (toInteger(right?.seq) ?? 0))
        .flatMap((character) => {
          const characterId = toInteger(character?.characterId);
          if (characterId === null) return [];
          const type = character.characterType === "outside_character" ? "outside" : "game";
          return [
            {
              type,
              id: characterId,
              name: type === "outside" ? (outsideNames.get(characterId) ?? null) : null
            }
          ];
        })
    };
    const key = String(id);
    const entries = byMusic.get(key) ?? [];
    entries.push({
      seq: toInteger(seq) ?? entries.length,
      publishedAt: toInteger(archivePublishedAt),
      vocal
    });
    byMusic.set(key, entries);
  }
  return new Map(
    [...byMusic].map(([key, entries]) => [
      key,
      entries
        .sort((left, right) => left.seq - right.seq)
        .map(({ publishedAt, vocal }) => ({ publishedAt, vocal }))
    ])
  );
};

// The master API hides a vocal whose `archivePublishedAt` is in the future unless spoiler is on.
const publishedVocalIndex = (
  index: ReadonlyMap<string, readonly DatedVocal[]>,
  spoiler: boolean,
  now: number
): Map<string, MusicListVocal[]> =>
  new Map(
    [...index].map(([key, entries]) => [
      key,
      entries
        .filter(({ publishedAt }) => spoiler || publishedAt === null || publishedAt <= now)
        .map((entry) => entry.vocal)
    ])
  );

/**
 * Vocals by music id from raw `musicVocals` rows, in their `seq` order; without `spoiler`, only
 * the vocals published by `now`.
 */
export const buildMusicVocalIndex = (
  rows: readonly unknown[],
  outsideCharacters: readonly OutsideCharacterOption[] = [],
  spoiler = false,
  now: number = Date.now()
): Map<string, MusicListVocal[]> =>
  publishedVocalIndex(buildDatedVocalIndex(rows, outsideCharacters), spoiler, now);

/** The region's outside characters, or [] when the table cannot be read. */
export const fetchOutsideCharacters = async (
  region: SupportedRegion
): Promise<OutsideCharacterOption[]> =>
  isRawMasterRegion(region)
    ? parseOutsideCharacters(await fetchRawMasterTable(region, "outsideCharacters"))
    : [];

/**
 * The region's vocals by music id that the visitor may see (see `buildMusicVocalIndex`), or null
 * when the vocal table cannot be read. `onIncomplete` is called when the vocal table or the
 * outside character names could not be read.
 */
export const fetchMusicVocalIndex = async (
  region: SupportedRegion,
  spoiler: boolean,
  onIncomplete: () => void = () => {}
): Promise<MusicVocalIndex | null> => {
  if (!isRawMasterRegion(region)) return null;
  const [rows, outsideRows] = await Promise.all([
    fetchRawMasterTable(region, "musicVocals"),
    fetchRawMasterTable(region, "outsideCharacters")
  ]);
  if (!rows || !outsideRows) onIncomplete();
  if (!rows) return null;
  // The raw table is cached as one array, so the index is built once per cached table. One
  // built without the outside character names is not kept, so the names come back with the table.
  let index = outsideRows ? indexCache.get(rows) : undefined;
  if (!index) {
    index = buildDatedVocalIndex(rows, parseOutsideCharacters(outsideRows));
    if (outsideRows) indexCache.set(rows, index);
  }
  return publishedVocalIndex(index, spoiler, Date.now());
};

/** Page items with their vocals (none when the index is missing). */
export const withMusicVocals = (
  items: readonly MusicListItem[],
  index: MusicVocalIndex | null
): MusicListEntry[] => items.map((item) => ({ ...item, vocals: index?.get(item.id) ?? [] }));
