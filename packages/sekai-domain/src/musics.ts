import type { UnitCode } from "./characters.js";
import { isRegion, type Region } from "./regions.js";
import { arr, num, obj, objs, str, time, type Json } from "./values.js";

// Songs (musics), their difficulties and vocal versions, read from the master API's
// `/musics/{region}/list` items and `/musics/{region}/{id}/detail`.

/** The game's difficulties, easiest first. */
export const musicDifficulties = ["easy", "normal", "hard", "expert", "master", "append"] as const;
export type MusicDifficultyName = (typeof musicDifficulties)[number];

export const isMusicDifficulty = (value: unknown): value is MusicDifficultyName =>
  typeof value === "string" && (musicDifficulties as readonly string[]).includes(value);

/** The game's difficulty colors. */
export const musicDifficultyColors: Readonly<Record<MusicDifficultyName, string>> = {
  easy: "#66bb22",
  normal: "#33aadd",
  hard: "#e6a100",
  expert: "#e0405e",
  master: "#a53bcb",
  append: "#d96cc4"
};

export type MusicDifficulty = {
  readonly difficulty: MusicDifficultyName;
  readonly level: number;
  /** The chart is at the upper end of its level, which the game shows as "29+". */
  readonly plus: boolean;
  /** Notes in the chart; null where the API leaves it out (list items). */
  readonly noteCount: number | null;
};

const toMusicDifficulty = (raw: Json): MusicDifficulty | null => {
  const difficulty = (str(raw.musicDifficulty) ?? str(raw.difficulty))?.toLowerCase();
  const level = num(raw.playLevel) ?? num(raw.level);
  if (!isMusicDifficulty(difficulty) || level === null) return null;
  return {
    difficulty,
    level,
    // Servers before game version 7.2.0 do not send the marker.
    plus: raw.isPlus === true,
    noteCount: num(raw.totalNoteCount) ?? num(raw.noteCount)
  };
};

/** A difficulty's level as the game writes it: `29`, or `29+` with the plus marker. */
export const formatMusicLevel = ({
  level,
  plus
}: Pick<MusicDifficulty, "level" | "plus">): string => `${level}${plus ? "+" : ""}`;

/** A song's difficulties in game order, one per difficulty. */
export const toMusicDifficulties = (value: unknown): MusicDifficulty[] => {
  const byName = new Map<MusicDifficultyName, MusicDifficulty>();
  for (const item of objs(value)) {
    const difficulty = toMusicDifficulty(item);
    if (difficulty && !byName.has(difficulty.difficulty))
      byName.set(difficulty.difficulty, difficulty);
  }
  return musicDifficulties.flatMap((name) => byName.get(name) ?? []);
};

/** The music tag (`tags`, the list's `tag` filter) of each unit's songs. */
export const musicTagByUnit: Readonly<Record<UnitCode, string>> = {
  light_sound: "light_music_club",
  idol: "idol",
  street: "street",
  theme_park: "theme_park",
  school_refusal: "school_refusal",
  piapro: "vocaloid"
};

const unitByMusicTag = new Map(
  Object.entries(musicTagByUnit).map(([unit, tag]) => [tag, unit as UnitCode])
);

/**
 * The unit a song belongs to, from its tags: a unit's own tag first, since unit songs feature
 * Virtual Singers too and so also carry `vocaloid`; a song tagged only `vocaloid` is the Virtual
 * Singers'. Null for songs of no unit (`other`).
 */
export const musicUnit = (tags: readonly string[]): UnitCode | null => {
  const units = tags.map((tag) => unitByMusicTag.get(tag)).filter((unit) => unit !== undefined);
  return units.find((unit) => unit !== "piapro") ?? units[0] ?? null;
};

/** Kinds of music video a song has (its `categories`); `image` means a still picture only. */
export const musicVideoKinds = ["mv", "mv_2d", "original"] as const;
export type MusicVideoKind = (typeof musicVideoKinds)[number];

export const toMusicVideoKinds = (categories: readonly string[]): MusicVideoKind[] =>
  musicVideoKinds.filter((kind) => categories.includes(kind));

export type Music = {
  readonly id: number;
  readonly title: string;
  readonly pronunciation: string | null;
  readonly assetBundleName: string | null;
  readonly lyricist: string | null;
  readonly composer: string | null;
  readonly arranger: string | null;
  readonly categories: readonly string[];
  readonly tags: readonly string[];
  readonly unit: UnitCode | null;
  /** When the song was added to the game. */
  readonly publishedAt: number | null;
  /** Seconds of silence before the song starts in its full audio. */
  readonly fillerSec: number | null;
  /** Difficulties as the list sends them (levels, no note counts); empty on detail. */
  readonly difficulties: readonly MusicDifficulty[];
  /** Servers that have the song; null when the response does not say. */
  readonly availableRegions: readonly Region[] | null;
  /** True for a song that is not on the JP server; null when the response does not say. */
  readonly regionLimited: boolean | null;
};

const strings = (value: unknown): string[] =>
  arr(value)
    .map(str)
    .filter((item): item is string => item !== null);

/** A credit (lyricist, composer, arranger); the game writes "-" for none. */
const credit = (value: unknown): string | null => {
  const name = str(value)?.trim();
  return name && name !== "-" ? name : null;
};

/** `availableRegions` / `regions` as known regions; null when absent. */
export const toRegions = (value: unknown): Region[] | null =>
  Array.isArray(value) ? strings(value).filter(isRegion) : null;

/**
 * A song from a list item, a `/musics/{region}/{id}` response or a detail's `music` (whose
 * `tags` the detail sends beside it: pass `{ ...detail.music, tags: detail.tags }`).
 */
export const toMusic = (value: unknown): Music | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  const title = str(raw?.title);
  if (raw === null || id === null || title === null) return null;
  const tags = [...new Set(strings(raw.tags))];
  return {
    id,
    title,
    pronunciation: str(raw.pronunciation),
    assetBundleName: str(raw.assetbundleName) ?? str(raw.assetBundleName),
    lyricist: credit(raw.lyricist),
    composer: credit(raw.composer),
    arranger: credit(raw.arranger),
    categories: strings(raw.categories),
    tags,
    unit: musicUnit(tags),
    publishedAt: time(raw.publishedAt),
    fillerSec: num(raw.fillerSec),
    difficulties: toMusicDifficulties(raw.difficulties),
    availableRegions: toRegions(raw.availableRegions),
    regionLimited: typeof raw.regionLimited === "boolean" ? raw.regionLimited : null
  };
};

/** Vocal versions in the order a song shows them; other kinds follow in the API's order. */
export const musicVocalKinds = [
  "sekai",
  "virtual_singer",
  "original_song",
  "another_vocal",
  "instrumental"
] as const;

export type MusicSinger = {
  /** A game character (1–26), or a singer from outside the game (`outside_character`). */
  readonly kind: "character" | "outside";
  readonly id: number;
  /** The name the API gives (in the region's language); null when absent. */
  readonly name: string | null;
};

export type MusicVocal = {
  readonly id: number;
  /** `sekai`, `virtual_singer`, `original_song`, `another_vocal`, `april_fool_2022`… */
  readonly kind: string;
  /** The game's own caption for the version, in the region's language. */
  readonly caption: string | null;
  readonly assetBundleName: string | null;
  readonly singers: readonly MusicSinger[];
};

const toSinger = (raw: Json): MusicSinger | null => {
  const id = num(raw.characterId) ?? num(raw.gameCharacterId);
  if (id === null) return null;
  return {
    kind: str(raw.characterType) === "outside_character" ? "outside" : "character",
    id,
    name: str(raw.name)?.trim() || null
  };
};

const kindRank = (kind: string): number => {
  const index = (musicVocalKinds as readonly string[]).indexOf(kind);
  return index === -1 ? musicVocalKinds.length : index;
};

/** A song's vocal versions: known kinds in `musicVocalKinds` order, then by the game's order. */
export const toMusicVocals = (value: unknown): MusicVocal[] =>
  objs(value)
    .map((raw, index) => {
      const id = num(raw.id);
      if (id === null) return null;
      const vocal: MusicVocal = {
        id,
        kind: str(raw.musicVocalType) ?? str(raw.vocalType) ?? "other",
        caption: str(raw.caption),
        assetBundleName: str(raw.assetbundleName) ?? str(raw.assetBundleName),
        singers: objs(raw.characters)
          .map(toSinger)
          .filter((singer) => singer !== null)
      };
      return { vocal, seq: num(raw.seq) ?? index };
    })
    .filter((entry) => entry !== null)
    .sort((a, b) => kindRank(a.vocal.kind) - kindRank(b.vocal.kind) || a.seq - b.seq)
    .map((entry) => entry.vocal);

/**
 * A song's playing time in seconds: its full audio's length less the silence before it
 * (`fillerSec`). Null when the audio length is unknown.
 */
export const musicLength = (
  audioSeconds: number | null | undefined,
  fillerSec: number | null | undefined
): number | null => {
  if (audioSeconds === null || audioSeconds === undefined || !Number.isFinite(audioSeconds))
    return null;
  if (audioSeconds <= 0) return null;
  const filler = fillerSec !== null && fillerSec !== undefined && fillerSec > 0 ? fillerSec : 0;
  return filler < audioSeconds ? audioSeconds - filler : audioSeconds;
};

/**
 * The region whose chart preview a song links to: JP holds every chart, so a song JP also has
 * uses JP's; a region-exclusive song (or one whose availability is unknown) uses its region's.
 */
export const musicChartRegion = (region: Region, regionLimited: boolean | null): Region =>
  regionLimited === false ? "jp" : region;
