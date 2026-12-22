import { describe, expect, it } from "vitest";
import {
  formatMusicLevel,
  musicChartRegion,
  musicLength,
  musicUnit,
  toMusic,
  toMusicDifficulties,
  toMusicVideoKinds,
  toMusicVocals
} from "./musics.js";

describe("toMusicDifficulties", () => {
  it("reads detail and list shapes into game order", () => {
    expect(
      toMusicDifficulties([
        { musicDifficulty: "master", playLevel: 26, isPlus: true, totalNoteCount: 1147 },
        { musicDifficulty: "easy", playLevel: 5, isPlus: false, totalNoteCount: 220 },
        { difficulty: "APPEND", level: 25 }
      ])
    ).toEqual([
      { difficulty: "easy", level: 5, plus: false, noteCount: 220 },
      { difficulty: "master", level: 26, plus: true, noteCount: 1147 },
      { difficulty: "append", level: 25, plus: false, noteCount: null }
    ]);
  });

  it("drops unknown difficulties, missing levels and duplicates", () => {
    expect(
      toMusicDifficulties([
        { musicDifficulty: "extreme", playLevel: 40 },
        { musicDifficulty: "hard" },
        { musicDifficulty: "expert", playLevel: 22 },
        { musicDifficulty: "expert", playLevel: 99 },
        "expert"
      ])
    ).toEqual([{ difficulty: "expert", level: 22, plus: false, noteCount: null }]);
    expect(toMusicDifficulties(null)).toEqual([]);
  });
});

describe("formatMusicLevel", () => {
  it("adds the plus marker after the level", () => {
    expect(formatMusicLevel({ level: 29, plus: true })).toBe("29+");
    expect(formatMusicLevel({ level: 29, plus: false })).toBe("29");
  });
});

describe("musicUnit", () => {
  it("prefers a unit's own tag over vocaloid", () => {
    expect(musicUnit(["all", "vocaloid", "light_music_club"])).toBe("light_sound");
    expect(musicUnit(["all", "school_refusal"])).toBe("school_refusal");
  });

  it("gives Virtual Singer songs to piapro and others to no unit", () => {
    expect(musicUnit(["all", "vocaloid"])).toBe("piapro");
    expect(musicUnit(["all", "other"])).toBeNull();
    expect(musicUnit([])).toBeNull();
  });
});

describe("toMusic", () => {
  const listItem = {
    id: 371,
    title: "sweety glitch",
    assetbundleName: "jacket_s_371",
    lyricist: "a",
    composer: "b",
    arranger: "c",
    categories: ["original"],
    tags: ["all", "vocaloid"],
    publishedAt: 1700000000000,
    fillerSec: 9,
    difficulties: [{ musicDifficulty: "master", playLevel: 30 }],
    availableRegions: ["en", "kr", "tw", "xx"],
    regionLimited: true
  };

  it("reads a list item", () => {
    expect(toMusic(listItem)).toEqual({
      id: 371,
      title: "sweety glitch",
      pronunciation: null,
      assetBundleName: "jacket_s_371",
      lyricist: "a",
      composer: "b",
      arranger: "c",
      categories: ["original"],
      tags: ["all", "vocaloid"],
      unit: "piapro",
      publishedAt: 1700000000000,
      fillerSec: 9,
      difficulties: [{ difficulty: "master", level: 30, plus: false, noteCount: null }],
      availableRegions: ["en", "kr", "tw"],
      regionLimited: true
    });
  });

  it("reads a detail's music and leaves unknown availability null", () => {
    const music = toMusic({
      id: 64,
      title: "ステラ",
      categories: ["mv"],
      arranger: "-",
      tags: ["all", "idol"]
    });
    expect(music?.arranger).toBeNull();
    expect(music?.unit).toBe("idol");
    expect(music?.availableRegions).toBeNull();
    expect(music?.regionLimited).toBeNull();
  });

  it("rejects a song without an id or title", () => {
    expect(toMusic({ title: "x" })).toBeNull();
    expect(toMusic({ id: 1 })).toBeNull();
    expect(toMusic(null)).toBeNull();
    // Safe as an array callback.
    expect([{ id: 1, title: "x" }].map(toMusic)[0]?.id).toBe(1);
  });
});

describe("toMusicVideoKinds", () => {
  it("keeps video categories in a fixed order", () => {
    expect(toMusicVideoKinds(["original", "image", "mv"])).toEqual(["mv", "original"]);
    expect(toMusicVideoKinds(["image"])).toEqual([]);
  });
});

describe("toMusicVocals", () => {
  it("orders kinds, keeps the game's order within a kind and reads singers", () => {
    const vocals = toMusicVocals([
      {
        id: 133,
        musicVocalType: "another_vocal",
        assetbundleName: "an_0064_02",
        seq: 3,
        characters: [{ characterId: 4, characterType: "game_character", name: "日野森 志歩" }]
      },
      {
        id: 664,
        musicVocalType: "original_song",
        caption: "バーチャル・シンガーver.",
        assetbundleName: "vs_0064_01",
        seq: 4,
        characters: [{ characterId: 21 }]
      },
      {
        id: 132,
        musicVocalType: "another_vocal",
        assetbundleName: "an_0064_01",
        seq: 2,
        characters: [{ characterId: 3 }]
      },
      { id: 9, musicVocalType: "april_fool_2022", seq: 0, characters: [] },
      {
        id: 56,
        musicVocalType: "sekai",
        assetbundleName: "0064_01",
        seq: 1,
        characters: [{ characterId: 1 }, { characterId: 3, characterType: "outside_character" }]
      },
      { musicVocalType: "sekai" }
    ]);
    expect(vocals.map((vocal) => vocal.id)).toEqual([56, 664, 132, 133, 9]);
    expect(vocals[0].singers).toEqual([
      { kind: "character", id: 1, name: null },
      { kind: "outside", id: 3, name: null }
    ]);
    expect(vocals[1]).toMatchObject({ kind: "original_song", caption: "バーチャル・シンガーver." });
    expect(vocals[3].singers[0].name).toBe("日野森 志歩");
  });
});

describe("musicLength", () => {
  it("is the full audio less the lead-in", () => {
    expect(musicLength(132.2, 9)).toBeCloseTo(123.2);
    expect(musicLength(120, null)).toBe(120);
  });

  it("is null without a usable audio length", () => {
    expect(musicLength(null, 9)).toBeNull();
    expect(musicLength(Number.NaN, 9)).toBeNull();
    expect(musicLength(Number.POSITIVE_INFINITY, 9)).toBeNull();
    expect(musicLength(0, 9)).toBeNull();
  });

  it("ignores a lead-in longer than the audio", () => {
    expect(musicLength(5, 9)).toBe(5);
  });
});

describe("musicChartRegion", () => {
  it("uses JP's chart for a song JP has, the region's otherwise", () => {
    expect(musicChartRegion("tw", false)).toBe("jp");
    expect(musicChartRegion("tw", true)).toBe("tw");
    expect(musicChartRegion("en", null)).toBe("en");
  });
});
