import { describe, expect, it } from "vitest";
import {
  EMPTY_MUSIC_DETAIL_CLASSIC_FIELDS,
  parseMusicDetailClassicFields
} from "./music-detail-classic";

describe("parseMusicDetailClassicFields", () => {
  it("reads the reading, the release conditions and the vocal type keys", () => {
    const fields = parseMusicDetailClassicFields({
      music: {
        id: 1,
        title: "Song",
        pronunciation: "そんぐ",
        releaseCondition: { id: 1, releaseConditionType: "none", sentence: "Unlocked" }
      },
      vocals: [
        {
          id: 10,
          musicId: 1,
          musicVocalType: "sekai",
          releaseCondition: {
            id: 5,
            releaseConditionType: "card_level",
            releaseConditionTypeLevel: 30,
            sentence: "Reach level 30"
          }
        },
        { id: 11, musicId: 1, musicVocalType: "virtual_singer" }
      ]
    });
    expect(fields.pronunciation).toBe("そんぐ");
    expect(fields.releaseCondition).toEqual({
      sentence: "Unlocked",
      key: { contentKey: "release_cond:none_1" }
    });
    expect(fields.vocals["10"]).toEqual({
      musicVocalType: "sekai",
      sentence: "Reach level 30",
      key: { contentKey: "release_cond:card_level", values: { level: 30 } }
    });
    expect(fields.vocals["11"]).toEqual({
      musicVocalType: "virtual_singer",
      sentence: null,
      key: null
    });
  });

  it("gives the empty fields for a payload without a song", () => {
    expect(parseMusicDetailClassicFields(null)).toEqual(EMPTY_MUSIC_DETAIL_CLASSIC_FIELDS);
    expect(parseMusicDetailClassicFields({ vocals: [] })).toEqual(
      EMPTY_MUSIC_DETAIL_CLASSIC_FIELDS
    );
  });
});
