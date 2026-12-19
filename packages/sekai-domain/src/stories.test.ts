import { describe, expect, it } from "vitest";
import {
  advanceProgress,
  cardStoryScenarioPath,
  parseReadingKey,
  parseStoryKey,
  progressRatio,
  readingKey,
  scenarioCharacters,
  scenarioLines,
  scenarioVoiceBundle,
  storyPath,
  talkVoicePaths
} from "./stories.js";

describe("story keys", () => {
  it("parses each kind's URL key", () => {
    expect(parseStoryKey("event", "120-3")).toEqual({ kind: "event", eventId: 120, episodeNo: 3 });
    expect(parseStoryKey("card", "997")).toEqual({ kind: "card", cardEpisodeId: 997 });
    expect(parseStoryKey("card", "500-2")).toEqual({ kind: "card", cardId: 500, part: 2 });
    expect(parseStoryKey("unit", "3-1")).toEqual({ kind: "unit", chapterId: 3, episodeNo: 1 });
    expect(parseStoryKey("character", "20")).toEqual({ kind: "character", characterId: 20 });
    expect(parseStoryKey("character", "20-1")).toEqual({ kind: "character", characterId: 20 });
    expect(parseStoryKey("live", "474-2")).toEqual({ kind: "live", liveId: 474, part: 2 });
  });

  it("rejects malformed keys", () => {
    for (const [kind, key] of [
      ["event", "120"],
      ["event", "120-0"],
      ["event", "a-1"],
      ["card", "500-3"],
      ["unit", "3"],
      ["character", "20-2"],
      ["live", "474"],
      ["special", "1"],
      ["event", "1-2-3"],
      ["event", "-1"]
    ]) {
      expect(parseStoryKey(kind, key), `${kind}/${key}`).toBeNull();
    }
  });

  it("round-trips reading keys and builds reader paths", () => {
    const chapter = { kind: "event", id: 120, no: 3 } as const;
    expect(readingKey(chapter)).toBe("event/120/3");
    expect(parseReadingKey("event/120/3")).toEqual(chapter);
    expect(parseReadingKey("event/120")).toBeNull();
    expect(parseReadingKey("film/1/1")).toBeNull();
    expect(storyPath("jp", chapter)).toBe("/story/jp/event/120-3");
    expect(storyPath("en", { kind: "card", id: 500, no: 2 })).toBe("/story/en/card/500-2");
    expect(storyPath("jp", { kind: "character", id: 20, no: 1 })).toBe("/story/jp/character/20");
    expect(storyPath("en", { kind: "live", id: 1, no: 4 })).toBe("/story/en/live/1-4");
    // Every path parses back to the same chapter.
    expect(parseStoryKey("card", "500-2")).toEqual({ kind: "card", cardId: 500, part: 2 });
  });
});

describe("scenario paths", () => {
  it("uses EN's card story folder", () => {
    expect(cardStoryScenarioPath("res003_no021", "003021_honami01", "jp")).toBe(
      "character/member/res003_no021/003021_honami01.asset"
    );
    expect(cardStoryScenarioPath("res003_no021", "003021_honami01", "en")).toBe(
      "character/member_scenario/res003_no021/003021_honami01.asset"
    );
  });

  it("fixes the known voice bundle offsets", () => {
    expect(scenarioVoiceBundle("event_120_01")).toBe("event_120_01");
    expect(scenarioVoiceBundle("event_170_02")).toBe("event_171_02");
    expect(scenarioVoiceBundle("★4冬弥・泉_前半")).toBe("012043_touya01");
  });

  it("adds part-voice fallbacks after the scenario's own voice", () => {
    expect(talkVoicePaths("event_120_01", "voice_1", false, undefined)).toEqual([
      "sound/scenario/voice/event_120_01/voice_1.mp3"
    ]);
    expect(
      talkVoicePaths("003021_honami01", "partvoice_x", true, {
        id: 3,
        characterId: 3,
        assetName: "03honami",
        unit: "light_sound"
      })
    ).toEqual([
      "sound/card_scenario/voice/003021_honami01/partvoice_x.mp3",
      "sound/scenario/part_voice/03honami_light_sound/partvoice_x.mp3",
      "sound/scenario/voice/part_voice_03honami_light_sound/partvoice_x.mp3"
    ]);
  });
});

describe("scenarioLines", () => {
  const scenario = {
    ScenarioId: "event_120_01",
    AppearCharacters: [{ Character2dId: 286, CostumeType: "v2_09kohane_school01" }],
    Snippets: [
      { Action: 6, ReferenceIndex: 0 },
      { Action: 7, ReferenceIndex: 0 },
      { Action: 1, ReferenceIndex: 0 },
      { Action: 1, ReferenceIndex: 1 },
      { Action: 6, ReferenceIndex: 1 },
      { Action: 6, ReferenceIndex: 2 },
      { Action: 1, ReferenceIndex: 2 },
      { Action: 1, ReferenceIndex: 9 }
    ],
    TalkData: [
      {
        TalkCharacters: [{ Character2dId: 286 }],
        WindowDisplayName: "こはね",
        Body: "……ふう\r\nよし",
        LipSync: 1,
        Voices: [{ Character2dId: 286, VoiceId: "voice_01" }]
      },
      {
        TalkCharacters: [{ Character2dId: 999 }],
        WindowDisplayName: "店員",
        Body: "いらっしゃいませ",
        LipSync: 2,
        Voices: []
      },
      { TalkCharacters: [], WindowDisplayName: "", Body: "（静かな昼休み）", Voices: [] }
    ],
    SpecialEffectData: [
      { EffectType: 8, StringVal: "昼休み", StringValSub: "" },
      { EffectType: 7, StringVal: "bg_c000202", StringValSub: "bg_c000202" },
      { EffectType: 24, StringVal: "あの日", StringValSub: "voice_fs" }
    ]
  };

  it("keeps scene headers, narration and dialogue in order", () => {
    expect(scenarioLines(scenario, { isCardStory: false })).toEqual([
      { kind: "scene", text: "昼休み" },
      {
        kind: "talk",
        name: "こはね",
        text: "……ふう\nよし",
        characterId: 9,
        voice: ["sound/scenario/voice/event_120_01/voice_01.mp3"],
        monologue: false
      },
      {
        kind: "talk",
        name: "店員",
        text: "いらっしゃいませ",
        characterId: null,
        voice: [],
        monologue: true
      },
      {
        kind: "narration",
        text: "あの日",
        voice: ["sound/scenario/voice/event_120_01/voice_fs.mp3"]
      },
      { kind: "narration", text: "（静かな昼休み）", voice: [] }
    ]);
  });

  it("reads nothing from a malformed document", () => {
    expect(scenarioLines(null, { isCardStory: false, characters: [] })).toEqual([]);
    expect(scenarioLines({ Snippets: "x" }, { isCardStory: false, characters: [] })).toEqual([]);
  });

  it("finds the game character of each costume in the cast", () => {
    expect(
      scenarioCharacters({
        AppearCharacters: [
          { Character2dId: 286, CostumeType: "v2_09kohane_school01" },
          { Character2dId: 286, CostumeType: "v2_09kohane_casual" },
          { Character2dId: 156, CostumeType: "clb01_21miku" },
          { Character2dId: 20, CostumeType: "20mizuki_normal" },
          { Character2dId: 400, CostumeType: "sub_mizukisister" },
          { Character2dId: 401, CostumeType: "mob_99xx" }
        ]
      }).map(({ id, characterId }) => [id, characterId])
    ).toEqual([
      [286, 9],
      [156, 21],
      [20, 20],
      [400, null],
      [401, null]
    ]);
  });
});

describe("reading progress", () => {
  it("keeps the furthest line and marks the chapter read at its end", () => {
    const first = advanceProgress(undefined, 4, 10, 1);
    expect(first).toEqual({ line: 4, total: 10, read: false, at: 1 });
    expect(advanceProgress(first, 2, 10, 2)).toEqual({ line: 4, total: 10, read: false, at: 2 });
    const done = advanceProgress(first, 9, 10, 3);
    expect(done.read).toBe(true);
    expect(progressRatio(done)).toBe(1);
    expect(progressRatio(first)).toBe(0.5);
    expect(progressRatio(undefined)).toBe(0);
    // A changed document restarts the count, but a read chapter stays read.
    expect(advanceProgress(done, 1, 12, 4)).toEqual({ line: 1, total: 12, read: true, at: 4 });
    expect(advanceProgress(undefined, 50, 10, 5).line).toBe(9);
  });
});
