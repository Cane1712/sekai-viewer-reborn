import { Live2DAssetType } from "@platform/live2d-story-player";
import { scenarioLines } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import {
  lineAtStep,
  nextCheckpoint,
  playbackScenario,
  previousStep,
  stageMap,
  stageMedia,
  stageUi,
  stepBeforeLine
} from "./stage-script.js";

const NOW = 0;
const WAIT = 1;
const talk = (name: string, body: string, voice: string | null) => ({
  TalkCharacters: [{ Character2dId: 1 }],
  WindowDisplayName: name,
  Body: body,
  LipSync: 1,
  Motions: [],
  Voices: voice ? [{ Character2dId: 1, VoiceId: voice, Volume: 1 }] : []
});
const effect = (type: number, value: string) => ({
  EffectType: type,
  StringVal: value,
  StringValSub: value,
  Duration: 0,
  IntVal: 0
});

/** Place, talk (+ motion), empty talk, caption, talk, sound effect. */
const raw = {
  ScenarioId: "event_01_01",
  FirstBackground: "bg_a",
  FirstBgm: "bgm01",
  FirstLayout: [
    {
      Character2dId: 1,
      CostumeType: "v2_01ichika_school",
      MotionName: "w-normal01",
      FacialName: "face_normal01",
      OffsetX: 0,
      PositionSide: 4
    }
  ],
  AppearCharacters: [{ Character2dId: 1, CostumeType: "v2_01ichika_school" }],
  Snippets: [
    { Action: 6, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 },
    { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 },
    { Action: 4, ProgressBehavior: NOW, ReferenceIndex: 0, Delay: 0 },
    { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 1, Delay: 0 },
    { Action: 6, ProgressBehavior: WAIT, ReferenceIndex: 1, Delay: 0 },
    { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 2, Delay: 0 },
    { Action: 7, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 }
  ],
  TalkData: [talk("Ichika", "Hello.", "v01"), talk("Ichika", "", null), talk("Saki", "Hi!", "v02")],
  LayoutData: [],
  SpecialEffectData: [effect(18, "Classroom"), effect(8, "Evening")],
  SoundData: [{ PlayMode: 0, Bgm: "", Se: "se00001", Volume: 1, SeBundleName: "", Duration: 0 }]
};

const data = (): NonNullable<ReturnType<typeof playbackScenario>> => {
  const result = playbackScenario(raw);
  if (result === null) throw new Error("fixture is not a scenario");
  return result;
};

describe("playbackScenario", () => {
  it("puts the first layout, music and background in front without changing the input", () => {
    const before = JSON.stringify(raw);
    const scenario = data();
    expect(JSON.stringify(raw)).toBe(before);
    expect(scenario.Snippets).toHaveLength(raw.Snippets.length + 3);
    expect(scenario.Snippets.slice(0, 3).map((snippet) => snippet.Action)).toEqual([2, 7, 6]);
    expect(scenario.SpecialEffectData.at(-1)).toMatchObject({
      EffectType: 7,
      StringValSub: "bg_a"
    });
    expect(scenario.SoundData.at(-1)).toMatchObject({ Bgm: "bgm01" });
    expect(scenario.LayoutData.at(-1)).toMatchObject({
      Type: 2,
      CostumeType: "v2_01ichika_school"
    });
  });

  it("refuses what is not a scenario", () => {
    expect(playbackScenario(null)).toBeNull();
    expect(playbackScenario({ Snippets: "x" })).toBeNull();
    expect(playbackScenario({ Snippets: [{}] })).toBeNull();
  });
});

describe("stage map", () => {
  it("stops where the player stops, with trailing immediate snippets", () => {
    const scenario = data();
    expect(nextCheckpoint(scenario, 0)).toBe(5);
    expect(nextCheckpoint(scenario, 8)).toBe(-1);
    expect(stageMap(scenario).steps).toEqual([0, 5, 6, 7, 8]);
  });

  it("stops at a choice only when it asks for one, as the player does", () => {
    const withChoice = (value: string) => {
      const scenario = data();
      const choice = scenario.SpecialEffectData.length;
      return {
        ...scenario,
        Snippets: [
          { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 },
          { Action: 6, ProgressBehavior: WAIT, ReferenceIndex: choice, Delay: 0 },
          { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 2, Delay: 0 },
          { Action: 7, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 }
        ],
        SpecialEffectData: [...scenario.SpecialEffectData, effect(23, value)]
      } as typeof scenario;
    };
    expect(nextCheckpoint(withChoice("『はい』/『いいえ』"), 0)).toBe(1);
    expect(nextCheckpoint(withChoice("『はい』"), 0)).toBe(2);
  });

  it("finds the reader's lines, as many as the text reader shows", () => {
    const map = stageMap(data());
    expect(map.lines).toEqual([3, 4, 7, 8]);
    expect(map.lines).toHaveLength(scenarioLines(raw, { isCardStory: false }).length);
  });

  it("maps steps to lines and lines to steps", () => {
    const map = stageMap(data());
    expect([0, 5, 6, 7, 8, -1].map((step) => lineAtStep(map, step))).toEqual([-1, 1, 1, 2, 3, 3]);
    expect([0, 1, 2, 3].map((line) => stepBeforeLine(map, line))).toEqual([0, 0, 6, 7]);
    expect(stepBeforeLine(map, 99)).toBe(7);
    expect([0, 5, 6, 7, 8].map((step) => previousStep(map, step))).toEqual([0, 0, 5, 6, 7]);
  });
});

describe("stage assets", () => {
  it("lists each background, sound and voice once, on its bucket path", () => {
    expect(stageMedia(data(), false)).toEqual([
      {
        identifier: "bgm01",
        type: Live2DAssetType.BackgroundMusic,
        path: "sound/scenario/bgm/bgm01/bgm01.mp3"
      },
      {
        identifier: "bg_a",
        type: Live2DAssetType.BackgroundImage,
        path: "scenario/background/bg_a/bg_a.webp"
      },
      {
        identifier: "v01",
        type: Live2DAssetType.Talk,
        path: "sound/scenario/voice/event_01_01/v01.mp3"
      },
      {
        identifier: "v02",
        type: Live2DAssetType.Talk,
        path: "sound/scenario/voice/event_01_01/v02.mp3"
      },
      {
        identifier: "se00001",
        type: Live2DAssetType.SoundEffect,
        path: "sound/scenario/se/se_pack00001/se00001.mp3"
      }
    ]);
  });

  it("uses the card voice folder for card stories", () => {
    const voices = stageMedia(data(), true).filter((asset) => asset.type === Live2DAssetType.Talk);
    expect(voices[0].path).toBe("sound/card_scenario/voice/event_01_01/v01.mp3");
  });

  it("adds effect sheets only when the scenario uses them", () => {
    expect(stageUi(data()).map((asset) => asset.identifier)).toEqual([
      "ui/text_underline",
      "ui/text_background",
      "ui/black_wipe"
    ]);
    const sekai = data();
    sekai.Snippets.push({
      Action: 6,
      ProgressBehavior: 1,
      ReferenceIndex: sekai.SpecialEffectData.length,
      Delay: 0
    });
    sekai.SpecialEffectData.push(effect(20, ""));
    expect(stageUi(sekai).at(-1)).toMatchObject({
      identifier: "ui/tex_scenario_tri_01",
      path: "scenario/effect/hologram/tex_scenario_tri_01.webp"
    });
  });
});

/** A scenario of `effects` as waiting special-effect snippets, then a final talk. */
const effectScenario = (
  effects: ReturnType<typeof effect>[],
  extra: Record<string, unknown> = {}
): NonNullable<ReturnType<typeof playbackScenario>> => {
  const scenario = playbackScenario({
    ScenarioId: "event_01_01",
    Snippets: [
      ...effects.map((_, index) => ({
        Action: 6,
        ProgressBehavior: WAIT,
        ReferenceIndex: index,
        Delay: 0
      })),
      { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 },
      { Action: 7, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 }
    ],
    TalkData: [talk("Ichika", "Hello.", null)],
    SpecialEffectData: effects,
    ...extra
  });
  if (scenario === null) throw new Error("fixture is not a scenario");
  return scenario;
};

describe("checkpoints of special effects", () => {
  it("stops at a caption, full-screen text and an asking choice, not at other effects", () => {
    const scenario = effectScenario([
      effect(7, "bg_b"),
      effect(24, "text_a"),
      effect(23, "A/B"),
      effect(20, "")
    ]);
    expect(stageMap(scenario).steps).toEqual([0, 1, 2, 4]);
  });

  it("does not stop at an immediate snippet, even a talk", () => {
    const scenario = effectScenario([effect(8, "caption")]);
    scenario.Snippets[0].ProgressBehavior = NOW;
    expect(nextCheckpoint(scenario, -1)).toBe(1);
  });

  it("does not stop at an effect whose data is missing", () => {
    const scenario = effectScenario([effect(8, "caption")]);
    scenario.Snippets[0].ReferenceIndex = 9;
    expect(nextCheckpoint(scenario, -1)).toBe(1);
  });

  it("does not stop at a snippet that is neither talk nor effect", () => {
    const scenario = effectScenario([effect(8, "caption")]);
    scenario.Snippets[0].Action = 2;
    expect(nextCheckpoint(scenario, -1)).toBe(1);
  });
});

describe("stageMedia of special effects and sounds", () => {
  it("lists full-screen text voices and movies on their paths, each once", () => {
    const scenario = effectScenario([
      effect(24, "fs_voice"),
      effect(24, "fs_voice"),
      effect(19, "opening_01"),
      effect(19, "movie_02"),
      effect(19, "")
    ]);
    const media = stageMedia(scenario, false).map((asset) => [asset.type, asset.path]);
    expect(media).toEqual([
      [Live2DAssetType.Talk, "sound/scenario/voice/event_01_01/fs_voice.mp3"],
      [Live2DAssetType.Video, "movie/opening_01/opening_01.mp4"],
      [Live2DAssetType.Video, "scenario/movie/movie_02/movie_02.mp4"]
    ]);
  });

  it("skips a background without a name and snippets whose data is missing", () => {
    const blank = { ...effect(7, ""), StringValSub: "" };
    const scenario = effectScenario([blank]);
    scenario.Snippets.push(
      { Action: 6, ProgressBehavior: WAIT, ReferenceIndex: 9, Delay: 0 },
      { Action: 7, ProgressBehavior: WAIT, ReferenceIndex: 9, Delay: 0 }
    );
    expect(stageMedia(scenario, false)).toEqual([]);
  });

  it("puts sound effects in the pack their number belongs to, and event ones in their event", () => {
    const sound = (Se: string) => ({
      PlayMode: 0,
      Bgm: "",
      Se,
      Volume: 1,
      SeBundleName: "",
      Duration: 0
    });
    const scenario = effectScenario([], {
      SoundData: [sound("se00528"), sound("se00529"), sound("se_event_05_x_01")]
    });
    scenario.Snippets.unshift(
      { Action: 7, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 },
      { Action: 7, ProgressBehavior: WAIT, ReferenceIndex: 1, Delay: 0 },
      { Action: 7, ProgressBehavior: WAIT, ReferenceIndex: 2, Delay: 0 }
    );
    expect(stageMedia(scenario, false).map((asset) => asset.path)).toEqual([
      "sound/scenario/se/se_pack00001/se00528.mp3",
      "sound/scenario/se/se_pack00001_b/se00529.mp3",
      "event_story/event_05_x/scenario_se/se_event_05_x_01.mp3"
    ]);
  });

  it("ignores a talk voice without an ID", () => {
    const scenario = effectScenario([]);
    scenario.TalkData[0].Voices = [{ Character2dId: 1, VoiceId: "", Volume: 1 }];
    expect(stageMedia(scenario, false)).toEqual([]);
  });
});

describe("stageUi effect sheets", () => {
  const ids = (effects: ReturnType<typeof effect>[]): string[] =>
    stageUi(effectScenario(effects))
      .slice(3)
      .map((asset) => asset.identifier);

  it("adds the hologram sheets for an attached character shader, once", () => {
    expect(ids([effect(22, ""), effect(22, "")])).toEqual([
      "ui/tex_scenario_tri_01",
      "ui/tex_scenario_kira",
      "ui/tex_scenario_light"
    ]);
  });

  it("shares the triangle sheet between sekai and hologram effects", () => {
    expect(ids([effect(20, ""), effect(22, "")])).toEqual([
      "ui/tex_scenario_tri_01",
      "ui/tex_scenario_kira",
      "ui/tex_scenario_light"
    ]);
  });

  it("adds the sheet of a played scenario effect by its name", () => {
    expect(ids([effect(15, "kirakira_02")])).toEqual(["ui/tex_kirakira_01"]);
    expect(ids([effect(15, "light_up_legend_01")])).toEqual(["ui/tex_light_up_legend"]);
    expect(ids([effect(15, "line")])).toEqual([]);
  });

  it("ignores effects whose data is missing", () => {
    const scenario = effectScenario([effect(20, "")]);
    scenario.Snippets[0].ReferenceIndex = 9;
    expect(stageUi(scenario)).toHaveLength(3);
  });
});
