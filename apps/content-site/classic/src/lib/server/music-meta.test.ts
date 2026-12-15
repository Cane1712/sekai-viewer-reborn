import { describe, expect, it } from "vitest";
import {
  buildMusicMetaPage,
  DEFAULT_MUSIC_META_QUERY,
  joinMusicMetas,
  noteCountKey,
  parseMusicMetaQuery,
  parseMusicMetaRecords,
  sortMusicMetaRows,
  type MusicMetaRecord,
  type MusicMetaSong
} from "./music-meta";

const raw = (musicId: number, difficulty: string, extra: Record<string, unknown> = {}) => ({
  music_id: musicId,
  difficulty,
  music_time: 120,
  event_rate: 114,
  base_score: 1,
  base_score_auto: 0.7,
  fever_score: 0.2,
  tap_count: 10,
  ...extra
});

const songs: MusicMetaSong[] = [
  {
    id: 1,
    title: "Tell Your World",
    levels: new Map([
      ["easy", 5],
      ["master", 26]
    ])
  },
  { id: 2, title: "ロキ", levels: new Map([["easy", 7]]) }
];

describe("parseMusicMetaRecords", () => {
  it("keeps well-formed records and drops the rest", () => {
    expect(
      parseMusicMetaRecords([
        raw(1, "easy"),
        raw(2, "easy", { base_score: "1" }),
        null,
        raw(1.5, "easy")
      ])
    ).toEqual([
      {
        musicId: 1,
        difficulty: "easy",
        musicTime: 120,
        eventRate: 114,
        baseScore: 1,
        feverScore: 0.2
      }
    ]);
    expect(parseMusicMetaRecords({})).toEqual([]);
  });
});

describe("joinMusicMetas", () => {
  it("keeps only metas whose song and difficulty exist and adds title, level and note count", () => {
    const records = parseMusicMetaRecords([
      raw(1, "easy"),
      raw(1, "master"),
      raw(1, "append"),
      raw(2, "easy"),
      raw(3, "easy")
    ]);
    const rows = joinMusicMetas(records, songs, new Map([[noteCountKey(1, "master"), 1147]]));
    expect(
      rows.map((row) => [row.musicId, row.difficulty, row.title, row.level, row.noteCount])
    ).toEqual([
      [1, "easy", "Tell Your World", 5, null],
      [1, "master", "Tell Your World", 26, 1147],
      [2, "easy", "ロキ", 7, null]
    ]);
  });
});

describe("sorting, filtering and paging", () => {
  const records: MusicMetaRecord[] = parseMusicMetaRecords([
    raw(2, "easy", { base_score: 0.9 }),
    raw(1, "master", { base_score: 1.2 }),
    raw(1, "easy", { base_score: 1.0 })
  ]);
  const rows = joinMusicMetas(records, songs, new Map([[noteCountKey(1, "easy"), 220]]));

  it("sorts by music id with difficulty order as the default", () => {
    expect(
      sortMusicMetaRows(rows, "music_id", "asc").map((row) => `${row.musicId}:${row.difficulty}`)
    ).toEqual(["1:easy", "1:master", "2:easy"]);
  });

  it("sorts by a numeric column in either order", () => {
    expect(sortMusicMetaRows(rows, "base_score", "desc").map((row) => row.baseScore)).toEqual([
      1.2, 1.0, 0.9
    ]);
    expect(sortMusicMetaRows(rows, "level", "asc").map((row) => row.level)).toEqual([5, 7, 26]);
  });

  it("puts rows without a value last in both orders", () => {
    expect(sortMusicMetaRows(rows, "note_count", "asc").map((row) => row.noteCount)).toEqual([
      220,
      null,
      null
    ]);
    expect(sortMusicMetaRows(rows, "note_count", "desc").map((row) => row.noteCount)).toEqual([
      220,
      null,
      null
    ]);
  });

  it("filters by title and pages the result", () => {
    const filtered = buildMusicMetaPage(rows, { ...DEFAULT_MUSIC_META_QUERY, q: "tell" });
    expect(filtered.total).toBe(2);
    const paged = buildMusicMetaPage(rows, { ...DEFAULT_MUSIC_META_QUERY, pageSize: 10, page: 9 });
    expect(paged).toMatchObject({ total: 3, page: 1, pageCount: 1 });
    expect(paged.rows).toHaveLength(3);
  });
});

describe("parseMusicMetaQuery", () => {
  it("reads valid values and falls back for the rest", () => {
    expect(
      parseMusicMetaQuery(
        new URLSearchParams("sort=fever_score&order=desc&page=3&pageSize=50&q=%20miku%20")
      )
    ).toEqual({ sort: "fever_score", order: "desc", page: 3, pageSize: 50, q: "miku" });
    expect(
      parseMusicMetaQuery(new URLSearchParams("sort=title&order=up&page=-1&pageSize=7"))
    ).toEqual(DEFAULT_MUSIC_META_QUERY);
    expect(parseMusicMetaQuery(new URLSearchParams({ q: "x".repeat(500) })).q).toHaveLength(100);
  });
});
