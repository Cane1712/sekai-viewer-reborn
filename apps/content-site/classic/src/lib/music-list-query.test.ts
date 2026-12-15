import { describe, expect, it } from "vitest";
import {
  clearMusicListFilters,
  countMusicListFilters,
  DEFAULT_MUSIC_LIST_QUERY,
  musicTagLogoUnit,
  parseMusicListQueryState,
  toMusicListSearchParams
} from "./music-list-query";

describe("music list query", () => {
  it("parses the classic extras: title sort, difficulty, level range and release dates", () => {
    const query = parseMusicListQueryState(
      new URLSearchParams(
        "sort_by=title&sort_order=asc&difficulty=master&level_min=30&level_max=33&released_from=2024-01-01&released_to=2024-03-31&outside_character=5"
      )
    );
    expect(query).toMatchObject({
      sortBy: "title",
      sortOrder: "asc",
      difficulty: "master",
      levelMin: 30,
      levelMax: 33,
      releasedFrom: "2024-01-01",
      releasedTo: "2024-03-31",
      outsideCharacter: ["5"]
    });
  });

  it("reads a legacy unit code only from the unit table's own entries", () => {
    const query = parseMusicListQueryState(
      new URLSearchParams("vocal_unit=constructor&vocal_unit=toString")
    );
    expect(query.tags).toEqual(["constructor", "toString"]);
  });

  it("drops malformed dates, levels and difficulties", () => {
    const query = parseMusicListQueryState(
      new URLSearchParams("difficulty=hardest&level_min=zero&level_max=99&released_from=2024-13-40")
    );
    expect(query).toMatchObject({ difficulty: "", levelMin: null, releasedFrom: "" });
    expect(query.levelMax === null || query.levelMax <= 40).toBe(true);
  });

  it("round-trips through URL parameters and leaves defaults out", () => {
    expect(toMusicListSearchParams(DEFAULT_MUSIC_LIST_QUERY).toString()).toBe("");
    const query = parseMusicListQueryState(
      new URLSearchParams(
        "sort_by=append&music_tag=street&vocal_character=1&difficulty=append&level_min=30&released_from=2024-01-01"
      )
    );
    const params = toMusicListSearchParams(query, 3);
    expect(params.get("page")).toBe("3");
    expect(parseMusicListQueryState(params)).toEqual(query);
  });

  it("counts filters and resets them like classic's Reset, keeping the spoiler setting", () => {
    const query = parseMusicListQueryState(
      new URLSearchParams("sort_by=title&name=x&difficulty=master&level_min=30&spoiler=true")
    );
    expect(countMusicListFilters(query)).toBeGreaterThanOrEqual(2);
    expect(clearMusicListFilters(query)).toEqual({ ...DEFAULT_MUSIC_LIST_QUERY, spoiler: true });
  });

  it("maps song tags to the unit logo classic shows", () => {
    expect(musicTagLogoUnit("vocaloid")).toBe("piapro");
    expect(musicTagLogoUnit("light_music_club")).toBe("light_sound");
    expect(musicTagLogoUnit("street")).toBe("street");
    expect(musicTagLogoUnit("other")).toBeNull();
  });
});
