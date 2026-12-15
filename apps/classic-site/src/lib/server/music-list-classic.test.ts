import { beforeEach, describe, expect, it, vi } from "vitest";

const raw = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[] | null>,
  fetchMusicCatalog: vi.fn()
}));
vi.mock("#classic/server/master-db-raw.js", () => ({
  isRawMasterRegion: () => true,
  fetchRawMasterTable: async (_region: string, table: string) => raw.tables[table] ?? null
}));
vi.mock("#content/lib/server/music-list.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#content/lib/server/music-list.js")>()),
  fetchMusicCatalog: raw.fetchMusicCatalog
}));

import type { MusicListItem } from "#content/lib/server/music-list.js";
import { DEFAULT_MUSIC_LIST_QUERY, type MusicListQueryState } from "#classic/music-list-query.js";
import { createClassicMusicListPage, loadMusicListEntryPage } from "./music-list-classic";
import { buildMusicVocalIndex } from "./music-list-vocals";

const makeItem = (overrides: Partial<MusicListItem>): MusicListItem => ({
  id: "1",
  title: "Song",
  assetBundleName: null,
  categories: ["mv"],
  composer: null,
  arranger: null,
  lyricist: null,
  vocalCharacters: [],
  tags: [],
  difficulties: [],
  difficultyLevels: [],
  levels: [],
  publishedAt: 0,
  availableRegions: ["jp"],
  regionLimited: false,
  ...overrides
});

const levels = (master: number, append?: number) => [
  { difficulty: "expert", level: String(master - 4) },
  { difficulty: "master", level: String(master) },
  ...(append === undefined ? [] : [{ difficulty: "append", level: String(append) }])
];

const catalog = [
  makeItem({
    id: "1",
    title: "Banana",
    tags: ["vocaloid"],
    composer: "A",
    difficulties: ["expert", "master", "append"],
    difficultyLevels: levels(30, 33),
    publishedAt: Date.UTC(2024, 0, 1, 12)
  }),
  makeItem({
    id: "2",
    title: "apple",
    tags: ["idol"],
    categories: ["mv", "original"],
    difficulties: ["expert", "master"],
    difficultyLevels: levels(26),
    publishedAt: Date.UTC(2024, 2, 31, 23)
  }),
  makeItem({
    id: "3",
    title: "Cherry",
    tags: ["vocaloid"],
    difficulties: ["expert", "master", "append"],
    difficultyLevels: levels(32, 28),
    publishedAt: Date.UTC(2024, 3, 1)
  })
];

const query = (overrides: Partial<MusicListQueryState>): MusicListQueryState => ({
  ...DEFAULT_MUSIC_LIST_QUERY,
  ...overrides
});
const ids = (overrides: Partial<MusicListQueryState>) =>
  createClassicMusicListPage(catalog, query(overrides), 1, 10).items.map((item) => item.id);

describe("createClassicMusicListPage", () => {
  it("lists the newest release first by default", () => {
    expect(ids({})).toEqual(["3", "2", "1"]);
  });

  it("sorts by title with a locale-aware collator", () => {
    expect(ids({ sortBy: "title", sortOrder: "asc" })).toEqual(["2", "1", "3"]);
    expect(ids({ sortBy: "title", sortOrder: "desc" })).toEqual(["3", "1", "2"]);
  });

  it("sorts by a difficulty's level and puts songs without that chart last", () => {
    expect(ids({ sortBy: "master", sortOrder: "desc" })).toEqual(["3", "1", "2"]);
    expect(ids({ sortBy: "append", sortOrder: "desc" })).toEqual(["1", "3", "2"]);
    expect(ids({ sortBy: "append", sortOrder: "asc" })).toEqual(["2", "3", "1"]);
  });

  it("filters by a difficulty and a level range", () => {
    expect(ids({ difficulty: "master", levelMin: 30 })).toEqual(["3", "1"]);
    expect(ids({ difficulty: "master", levelMin: 27, levelMax: 31 })).toEqual(["1"]);
    expect(ids({ difficulty: "append" })).toEqual(["3", "1"]);
    expect(ids({ difficulty: "append", levelMax: 30 })).toEqual(["3"]);
    expect(ids({ levelMin: 33 })).toEqual(["1"]);
  });

  it("filters by release date in whole UTC days, both ends included", () => {
    expect(ids({ releasedFrom: "2024-01-01", releasedTo: "2024-03-31" })).toEqual(["2", "1"]);
    expect(ids({ releasedFrom: "2024-04-01" })).toEqual(["3"]);
    expect(ids({ releasedTo: "2023-12-31" })).toEqual([]);
  });

  it("keeps Reborn's title, MV type and creator filters and adds the tag filter", () => {
    expect(ids({ name: "an" })).toEqual(["1"]);
    expect(ids({ categories: ["original"] })).toEqual(["2"]);
    expect(ids({ composer: "A" })).toEqual(["1"]);
    expect(ids({ tags: ["vocaloid"] })).toEqual(["3", "1"]);
  });

  it("pages the sorted rows", () => {
    const page = createClassicMusicListPage(catalog, query({ sortBy: "id" }), 2, 2);
    expect(page.items.map((item) => item.id)).toEqual(["1"]);
    expect(page.pagination).toMatchObject({ page: 2, total: 3, totalPages: 2, hasNext: false });
  });

  it("filters game and outside vocal characters within one vocal, as classic", () => {
    const index = buildMusicVocalIndex(
      [
        { musicId: 1, seq: 1, characters: [{ characterType: "game_character", characterId: 1 }] },
        {
          musicId: 1,
          seq: 2,
          characters: [
            { characterType: "game_character", characterId: 21 },
            { characterType: "outside_character", characterId: 5 }
          ]
        },
        {
          musicId: 2,
          seq: 1,
          characters: [
            { characterType: "game_character", characterId: 1 },
            { characterType: "game_character", characterId: 21 }
          ]
        }
      ],
      [{ id: 5, name: "Outside" }]
    );
    const page = (overrides: Partial<MusicListQueryState>) =>
      createClassicMusicListPage(catalog, query(overrides), 1, 10, index).items.map(
        (item) => item.id
      );
    expect(page({ vocalCharacter: ["1", "21"] })).toEqual(["2"]);
    expect(page({ vocalCharacter: ["21"], outsideCharacter: ["5"] })).toEqual(["1"]);
    expect(page({ vocalCharacter: ["1"] })).toEqual(["2", "1"]);
  });

  it("leaves out vocals published after now unless spoiler is on", () => {
    const now = Date.UTC(2026, 0, 1);
    const rows = [
      { musicId: 1, seq: 1, archivePublishedAt: now - 1, characters: [{ characterId: 1 }] },
      { musicId: 1, seq: 2, archivePublishedAt: now + 1, characters: [{ characterId: 22 }] }
    ];
    const vocalIds = (spoiler: boolean) =>
      (buildMusicVocalIndex(rows, [], spoiler, now).get("1") ?? []).map((vocal) =>
        vocal.characters.map((character) => character.id)
      );
    expect(vocalIds(false)).toEqual([[1]]);
    expect(vocalIds(true)).toEqual([[1], [22]]);

    const filtered = (spoiler: boolean) =>
      createClassicMusicListPage(
        catalog,
        query({ vocalCharacter: ["22"], spoiler }),
        1,
        10,
        buildMusicVocalIndex(rows, [], spoiler, now)
      ).items.map((item) => item.id);
    expect(filtered(false)).toEqual([]);
    expect(filtered(true)).toEqual(["1"]);
  });
});

describe("loadMusicListEntryPage", () => {
  const vocalRows = () => [
    {
      musicId: 1,
      seq: 1,
      characters: [{ characterType: "outside_character", characterId: 2, seq: 1 }]
    }
  ];

  beforeEach(() => {
    raw.fetchMusicCatalog.mockResolvedValue([makeItem({ id: "1" })]);
    raw.tables = { musicVocals: vocalRows(), outsideCharacters: [{ id: 2, name: "KAITO" }] };
  });

  const load = async () => {
    const onIncomplete = vi.fn();
    const page = await loadMusicListEntryPage(
      "https://api.test",
      "jp",
      { ...DEFAULT_MUSIC_LIST_QUERY },
      1,
      onIncomplete
    );
    return { vocals: page.items[0]?.vocals, incomplete: onIncomplete.mock.calls.length > 0 };
  };

  it("adds each song's vocals with the outside character names", async () => {
    expect(await load()).toEqual({
      vocals: [{ characters: [{ type: "outside", id: 2, name: "KAITO" }] }],
      incomplete: false
    });
  });

  it("reports the page incomplete when the vocal table could not be read", async () => {
    raw.tables.musicVocals = null;
    expect(await load()).toEqual({ vocals: [], incomplete: true });
  });

  it("reports missing outside character names and reads them again on the next request", async () => {
    raw.tables.outsideCharacters = null;
    expect(await load()).toEqual({
      vocals: [{ characters: [{ type: "outside", id: 2, name: null }] }],
      incomplete: true
    });

    raw.tables.outsideCharacters = [{ id: 2, name: "KAITO" }];
    expect((await load()).vocals).toEqual([
      { characters: [{ type: "outside", id: 2, name: "KAITO" }] }
    ]);
  });
});
