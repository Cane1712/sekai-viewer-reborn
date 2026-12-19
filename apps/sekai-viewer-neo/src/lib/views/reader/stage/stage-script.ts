// The story stage's view of a scenario, kept pure so it can be tested: the playback copy of the
// scenario, the media it needs, and the map between the reader's lines and the player's
// checkpoints. Ported from apps/media-lab-site (src/lib/story/scenario-process.ts, story-media.ts,
// player/ui_assets.ts) and the checkpoint rule of Live2DController.step_until_checkpoint.

import {
  CharacterLayoutDepthType,
  CharacterLayoutMoveSpeedType,
  CharacterLayoutType,
  Live2DAssetType,
  SeScenarioEffectType,
  SnippetAction,
  simpleSelectableAsks,
  SnippetProgressBehavior,
  SoundPlayMode,
  SpecialEffectType,
  type IScenarioData
} from "@platform/live2d-story-player";
import { scenarioLines, scenarioVoiceBundle, talkVoicePaths } from "@platform/sekai-domain";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * A playback copy of a scenario document, or null when it is not one. The first background, music
 * and character layout become ordinary snippets in front, so the player walks one list. The input
 * is not changed (the text reader reads it too).
 */
export const playbackScenario = (raw: unknown): IScenarioData | null => {
  if (!isRecord(raw) || !Array.isArray(raw.Snippets) || raw.Snippets.length < 2) return null;
  const data = structuredClone(raw) as unknown as IScenarioData;
  data.ScenarioId = typeof data.ScenarioId === "string" ? data.ScenarioId : "";
  data.AppearCharacters = list(data.AppearCharacters) as IScenarioData["AppearCharacters"];
  data.FirstLayout = list(data.FirstLayout) as IScenarioData["FirstLayout"];
  data.TalkData = list(data.TalkData) as IScenarioData["TalkData"];
  data.LayoutData = list(data.LayoutData) as IScenarioData["LayoutData"];
  data.SpecialEffectData = list(data.SpecialEffectData) as IScenarioData["SpecialEffectData"];
  data.SoundData = list(data.SoundData) as IScenarioData["SoundData"];

  const { Snippets, SpecialEffectData, SoundData, LayoutData } = data;
  const now = (Action: SnippetAction, ReferenceIndex: number) => ({
    Action,
    ProgressBehavior: SnippetProgressBehavior.Now,
    ReferenceIndex,
    Delay: 0
  });
  if (data.FirstBackground) {
    Snippets.unshift(now(SnippetAction.SpecialEffect, SpecialEffectData.length));
    SpecialEffectData.push({
      EffectType: SpecialEffectType.ChangeBackground,
      StringVal: data.FirstBackground,
      StringValSub: data.FirstBackground,
      Duration: 0,
      IntVal: 0
    });
  }
  if (data.FirstBgm) {
    Snippets.unshift(now(SnippetAction.Sound, SoundData.length));
    SoundData.push({
      PlayMode: SoundPlayMode.CrossFade,
      Bgm: data.FirstBgm,
      Se: "",
      Volume: 1,
      SeBundleName: "",
      Duration: 2.5
    });
  }
  for (const layout of data.FirstLayout) {
    Snippets.unshift(now(SnippetAction.CharacterLayout, LayoutData.length));
    LayoutData.push({
      Type: CharacterLayoutType.Appear,
      SideFrom: layout.PositionSide,
      SideFromOffsetX: layout.OffsetX,
      SideTo: layout.PositionSide,
      SideToOffsetX: layout.OffsetX,
      DepthType: CharacterLayoutDepthType.None,
      Character2dId: layout.Character2dId,
      CostumeType: layout.CostumeType,
      MotionName: layout.MotionName,
      FacialName: layout.FacialName,
      MoveSpeedType: CharacterLayoutMoveSpeedType.Normal
    });
  }
  return data;
};

// ---- lines and checkpoints ----

/** Where playback can stop: a talk, a caption, full-screen text, a choice that asks, or the end. */
const isCheckpoint = (data: IScenarioData, step: number): boolean => {
  const snippets = data.Snippets;
  if (step >= snippets.length - 1) return true;
  const snippet = snippets[step];
  if (snippet.ProgressBehavior === SnippetProgressBehavior.Now) return false;
  if (snippet.Action === SnippetAction.Talk) return true;
  if (snippet.Action !== SnippetAction.SpecialEffect) return false;
  const effect = data.SpecialEffectData[snippet.ReferenceIndex];
  const type = effect?.EffectType;
  return (
    type === SpecialEffectType.Telop ||
    type === SpecialEffectType.FullScreenText ||
    (type === SpecialEffectType.SimpleSelectable && simpleSelectableAsks(effect.StringVal))
  );
};

/**
 * The step playback stops at after playing on from `step`, or -1 when it reaches the end: the
 * same walk as `Live2DController.step_until_checkpoint`.
 */
export const nextCheckpoint = (data: IScenarioData, step: number): number => {
  const last = data.Snippets.length - 1;
  let current = step;
  do current += 1;
  while (!isCheckpoint(data, current));
  while (
    current < last &&
    data.Snippets[current + 1].ProgressBehavior === SnippetProgressBehavior.Now
  )
    current += 1;
  return current >= last ? -1 : current;
};

/** How the reader's lines sit on the player's steps. */
export type StageMap = {
  /** The snippet of each reader line, in order. */
  readonly lines: readonly number[];
  /** Every step playback stops at, from 0 (before the first line). */
  readonly steps: readonly number[];
};

/**
 * The map of a playback scenario. A reader line is a snippet that `scenarioLines` turns into a
 * line, so both always agree on what a line is.
 */
export const stageMap = (data: IScenarioData): StageMap => {
  const lines: number[] = [];
  data.Snippets.forEach((snippet, index) => {
    const one = scenarioLines(
      { ...data, Snippets: [snippet] },
      { isCardStory: false, characters: [] }
    );
    if (one.length > 0) lines.push(index);
  });
  const steps = [0];
  for (let step = nextCheckpoint(data, 0); step !== -1; step = nextCheckpoint(data, step))
    steps.push(step);
  return { lines, steps };
};

/** The reader line on stage once playback stops at `step` (-1: the end); -1 before any line. */
export const lineAtStep = (map: StageMap, step: number): number => {
  if (step === -1) return map.lines.length - 1;
  let line = -1;
  while (line + 1 < map.lines.length && map.lines[line + 1] <= step) line += 1;
  return line;
};

/** The step to play on from so that playback shows reader line `line`. */
export const stepBeforeLine = (map: StageMap, line: number): number => {
  const snippet = map.lines[Math.max(0, Math.min(line, map.lines.length - 1))] ?? 0;
  let index = 1;
  while (index < map.steps.length && map.steps[index] < snippet) index += 1;
  return map.steps[index - 1];
};

/** The step before `step` that playback stops at (0 at the start). */
export const previousStep = (map: StageMap, step: number): number => {
  let index = map.steps.length - 1;
  while (index > 0 && map.steps[index] >= step) index -= 1;
  return map.steps[index];
};

// ---- media ----

/** A file the player loads, by its path on the region's bucket (or the app, for `local`). */
export type StageAsset = {
  readonly identifier: string;
  readonly type: Live2DAssetType;
  readonly path: string;
  readonly local?: boolean;
};

const soundEffectPath = (se: string): string => {
  if (se.startsWith("se_event")) {
    const event = se.split("_").slice(1, -1).join("_");
    return `event_story/${event}/scenario_se/${se}.mp3`;
  }
  const pack =
    /^se\d{5}$/.test(se) && Number.parseInt(se.slice(2), 10) <= 528
      ? "se_pack00001"
      : "se_pack00001_b";
  return `sound/scenario/se/${pack}/${se}.mp3`;
};

const moviePath = (movie: string): string =>
  movie.includes("opening")
    ? `movie/${movie}/${movie}.mp4`
    : `scenario/movie/${movie}/${movie}.mp4`;

/** Every background, sound, voice and movie a playback scenario uses, once each. */
export const stageMedia = (data: IScenarioData, isCardStory: boolean): StageAsset[] => {
  const assets: StageAsset[] = [];
  const add = (identifier: string, type: Live2DAssetType, path: string): void => {
    if (!assets.some((asset) => asset.type === type && asset.path === path))
      assets.push({ identifier, type, path });
  };
  const voiceBundle = scenarioVoiceBundle(data.ScenarioId);
  for (const snippet of data.Snippets) {
    if (snippet.Action === SnippetAction.Talk) {
      for (const voice of data.TalkData[snippet.ReferenceIndex]?.Voices ?? []) {
        if (!voice.VoiceId) continue;
        const [path] = talkVoicePaths(data.ScenarioId, voice.VoiceId, isCardStory, undefined);
        add(voice.VoiceId, Live2DAssetType.Talk, path);
      }
    } else if (snippet.Action === SnippetAction.SpecialEffect) {
      const effect = data.SpecialEffectData[snippet.ReferenceIndex];
      if (!effect) continue;
      if (effect.EffectType === SpecialEffectType.ChangeBackground && effect.StringValSub) {
        const name = effect.StringValSub;
        add(name, Live2DAssetType.BackgroundImage, `scenario/background/${name}/${name}.webp`);
      } else if (effect.EffectType === SpecialEffectType.FullScreenText && effect.StringValSub) {
        add(
          effect.StringValSub,
          Live2DAssetType.Talk,
          `sound/scenario/voice/${voiceBundle}/${effect.StringValSub}.mp3`
        );
      } else if (effect.EffectType === SpecialEffectType.Movie && effect.StringVal) {
        add(effect.StringVal, Live2DAssetType.Video, moviePath(effect.StringVal));
      }
    } else if (snippet.Action === SnippetAction.Sound) {
      const sound = data.SoundData[snippet.ReferenceIndex];
      if (sound?.Bgm) {
        add(
          sound.Bgm,
          Live2DAssetType.BackgroundMusic,
          `sound/scenario/bgm/${sound.Bgm}/${sound.Bgm}.mp3`
        );
      } else if (sound?.Se) {
        add(sound.Se, Live2DAssetType.SoundEffect, soundEffectPath(sound.Se));
      }
    }
  }
  return assets;
};

const hologram = "scenario/effect/hologram/";

/** The player's own pictures: the dialog box (from the app) and the effects the scenario uses. */
export const stageUi = (data: IScenarioData): StageAsset[] => {
  const local = (name: string): StageAsset => ({
    identifier: `ui/${name}`,
    type: Live2DAssetType.UI,
    path: `live2d/story-player-ui/${name}.svg`,
    local: true
  });
  const sheet = (identifier: string, path: string): StageAsset => ({
    identifier,
    type: Live2DAssetType.UISheet,
    path
  });
  const triangles = sheet("ui/tex_scenario_tri_01", `${hologram}tex_scenario_tri_01.webp`);
  const groups: Record<string, StageAsset[]> = {
    sekai: [triangles],
    hologram: [
      triangles,
      {
        identifier: "ui/tex_scenario_kira",
        type: Live2DAssetType.UI,
        path: `${hologram}tex_scenario_kira.webp`
      },
      {
        identifier: "ui/tex_scenario_light",
        type: Live2DAssetType.UI,
        path: `${hologram}tex_scenario_light.webp`
      }
    ],
    kirakira: [sheet("ui/tex_kirakira_01", "scenario/effect/kirakira_01/tex_kirakira_01.webp")],
    lightUpLegend: [
      sheet("ui/tex_light_up_legend", "scenario/effect/light_up_legend_01/tex_light_up_legend.webp")
    ]
  };
  const sekai = new Set([
    SpecialEffectType.SekaiIn,
    SpecialEffectType.SekaiOut,
    SpecialEffectType.SekaiInCenter,
    SpecialEffectType.SekaiOutCenter
  ]);
  const used = new Set<string>();
  for (const snippet of data.Snippets) {
    if (snippet.Action !== SnippetAction.SpecialEffect) continue;
    const effect = data.SpecialEffectData[snippet.ReferenceIndex];
    if (!effect) continue;
    if (sekai.has(effect.EffectType)) used.add("sekai");
    else if (effect.EffectType === SpecialEffectType.AttachCharacterShader) used.add("hologram");
    else if (effect.EffectType === SpecialEffectType.PlayScenarioEffect) {
      if (SeScenarioEffectType.kirakira.includes(effect.StringVal)) used.add("kirakira");
      else if (SeScenarioEffectType.light_up_legend.includes(effect.StringVal))
        used.add("lightUpLegend");
    }
  }
  const assets = [local("text_underline"), local("text_background"), local("black_wipe")];
  for (const group of used)
    for (const asset of groups[group])
      if (!assets.some((existing) => existing.identifier === asset.identifier)) assets.push(asset);
  return assets;
};
