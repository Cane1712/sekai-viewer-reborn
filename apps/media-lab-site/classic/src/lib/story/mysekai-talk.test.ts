import { describe, expect, it } from "vitest";
import {
  buildMysekaiTalkIndex,
  filterMysekaiTalks,
  mysekaiChibiPath,
  mysekaiPageNumbers,
  mysekaiVoicePaths,
  parseMysekaiScript
} from "#classic/story/mysekai-talk.js";

const index = buildMysekaiTalkIndex({
  talks: [
    {
      id: 1,
      mysekaiGameCharacterUnitGroupId: 10,
      mysekaiCharacterTalkConditionGroupId: 500,
      assetbundleName: "mysekai/talk/scenario/talk",
      lua: "talk_1"
    },
    {
      id: 2,
      mysekaiGameCharacterUnitGroupId: 11,
      mysekaiCharacterTalkConditionGroupId: 600,
      assetbundleName: "mysekai/talk/scenario/talk",
      lua: "talk_2"
    },
    {
      id: 3,
      mysekaiGameCharacterUnitGroupId: 12,
      mysekaiCharacterTalkConditionGroupId: 700,
      assetbundleName: "mysekai/talk/scenario/talk",
      lua: "talk_3"
    }
  ],
  characterUnitGroups: [
    { id: 10, gameCharacterUnitId1: 1 },
    { id: 11, gameCharacterUnitId1: 1, gameCharacterUnitId2: 5 },
    { id: 12, gameCharacterUnitId1: 31, gameCharacterUnitId2: 17 }
  ],
  conditions: [
    {
      id: 1,
      mysekaiCharacterTalkConditionType: "mysekai_fixture_id",
      mysekaiCharacterTalkConditionTypeValue: 272
    },
    {
      id: 2,
      mysekaiCharacterTalkConditionType: "mysekai_phenomena_id",
      mysekaiCharacterTalkConditionTypeValue: 3
    }
  ],
  conditionGroups: [
    { id: 1, groupId: 500, mysekaiCharacterTalkConditionId: 1 },
    { id: 2, groupId: 600, mysekaiCharacterTalkConditionId: 2 }
  ],
  fixtures: [
    {
      id: 272,
      name: "Table",
      assetbundleName: "mdl_table",
      mysekaiFixtureType: "normal",
      mysekaiSettableLayoutType: "floor"
    }
  ],
  gameCharacterUnits: [
    { id: 1, gameCharacterId: 1, unit: "light_sound" },
    { id: 5, gameCharacterId: 5, unit: "idol" },
    { id: 17, gameCharacterId: 17, unit: "school_refusal" },
    { id: 31, gameCharacterId: 21, unit: "school_refusal" }
  ]
});

describe("MySekai talk index", () => {
  it("joins characters through the unit groups and fixtures through the conditions", () => {
    expect(index.byId.get(1)).toMatchObject({ unitIds: [1], characterIds: [1], fixtureId: 272 });
    expect(index.byId.get(2)).toMatchObject({ characterIds: [1, 5], fixtureId: undefined });
    expect(index.byId.get(3)).toMatchObject({
      characterIds: [21, 17],
      units: ["school_refusal", "school_refusal"]
    });
    expect(index.fixtures.get(272)).toEqual({
      id: 272,
      name: "Table",
      thumbnailPath: "mysekai/thumbnail/fixture/mdl_table_1.webp"
    });
  });

  it("falls back to classic's unit numbering without gameCharacterUnits", () => {
    const fallback = buildMysekaiTalkIndex({
      talks: [
        {
          id: 9,
          mysekaiGameCharacterUnitGroupId: 1,
          mysekaiCharacterTalkConditionGroupId: 1,
          assetbundleName: "b",
          lua: "l"
        }
      ],
      characterUnitGroups: [{ id: 1, gameCharacterUnitId1: 28, gameCharacterUnitId2: 6 }]
    });
    expect(fallback.byId.get(9)).toMatchObject({
      characterIds: [21, 6],
      units: ["idol", "idol"]
    });
  });
});

describe("MySekai talk filters", () => {
  it("shows nothing until a character is picked, then talks with every picked character", () => {
    const all = { units: [], fixture: "all" as const };
    expect(filterMysekaiTalks(index.talks, { characters: [], ...all })).toEqual([]);
    expect(filterMysekaiTalks(index.talks, { characters: [1], ...all }).map((t) => t.id)).toEqual([
      1, 2
    ]);
    expect(
      filterMysekaiTalks(index.talks, { characters: [1, 5], ...all }).map((t) => t.id)
    ).toEqual([2]);
  });

  it("filters by fixture association", () => {
    const ids = (fixture: "fixture" | "non-fixture") =>
      filterMysekaiTalks(index.talks, { characters: [1], units: [], fixture }).map((t) => t.id);
    expect(ids("fixture")).toEqual([1]);
    expect(ids("non-fixture")).toEqual([2]);
  });

  it("applies the supporting unit filter only while a virtual singer is picked", () => {
    const run = (characters: number[], units: string[]) =>
      filterMysekaiTalks(index.talks, { characters, units, fixture: "all" }).map((t) => t.id);
    expect(run([21], ["school_refusal"])).toEqual([3]);
    expect(run([21], ["idol"])).toEqual([]);
    expect(run([1], ["idol"])).toEqual([1, 2]);
  });
});

describe("MySekai talk scripts", () => {
  const source = [
    "-- シナリオID : mysekai_talk_release_031_0035",
    'label("ミク")',
    'voice("talk", "partvoice_mysekai_52_021_night", Characters.NigMiku)',
    'text("すごい。\\nお水がたくさん")',
    "wait_click()",
    'label("ミク")',
    'text("どこから")',
    "wait_click()",
    "wait_time(0.5, false)"
  ].join("\n");

  it("reads one line per click with label, voice and text", () => {
    expect(parseMysekaiScript(source)).toEqual({
      scenarioId: "mysekai_talk_release_031_0035",
      lines: [
        {
          label: "ミク",
          voiceFile: "partvoice_mysekai_52_021_night",
          voiceCharacter: "NigMiku",
          text: "すごい。\nお水がたくさん"
        },
        { label: "ミク", voiceFile: undefined, voiceCharacter: undefined, text: "どこから" }
      ]
    });
  });

  it("builds talk and part voice paths with the piapro fallback", () => {
    expect(mysekaiVoicePaths("voice_a_01", "scenario_1", "idol")).toEqual([
      "mysekai/talk/voice/scenario_1/voice_a_01.mp3"
    ]);
    expect(mysekaiVoicePaths("partvoice_mysekai_52_021_night", "s", "school_refusal")).toEqual([
      "mysekai/talk/part_voice/mysekai_part_voice_v2_21miku_school_refusal/partvoice_mysekai_52_021_night.mp3",
      "mysekai/talk/part_voice/mysekai_part_voice_v2_21miku_piapro/partvoice_mysekai_52_021_night.mp3"
    ]);
    expect(mysekaiVoicePaths("voice_a", undefined, "idol")).toEqual([]);
  });
});

describe("MySekai talk paging and icons", () => {
  it("shows first, last and the neighbours of the current page", () => {
    expect(mysekaiPageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(mysekaiPageNumbers(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
  });

  it("has chibi icons for the 56 character units only", () => {
    expect(mysekaiChibiPath(31)).toBe("chibi/31.webp");
    expect(mysekaiChibiPath(0)).toBeNull();
    expect(mysekaiChibiPath(57)).toBeNull();
  });
});
