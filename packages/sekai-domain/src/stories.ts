// Stories: the reader's URL keys, reading-progress keys, scenario asset paths, and a scenario
// document (the game's raw `*.asset` JSON) flattened into the lines a text reader shows.
// Path rules follow apps/media-lab-site/src/lib/story/story-urls.ts (verified there against the
// storage host).

import type { Region } from "./regions.js";
import { arr, num, obj, objs, str } from "./values.js";

/** The story kinds the reader opens. */
export const storyKinds = ["event", "card", "unit", "character", "live"] as const;
export type StoryKind = (typeof storyKinds)[number];

export const isStoryKind = (value: unknown): value is StoryKind =>
  typeof value === "string" && (storyKinds as readonly string[]).includes(value);

/**
 * A story named by its URL key (`/story/<region>/<kind>/<key>`):
 * - event: `<eventId>-<episodeNo>`
 * - card: `<cardEpisodeId>`, or `<cardId>-<part>` (part 1 or 2)
 * - unit: `<chapterId>-<episodeNo>` (a unit story chapter's ID, unique across units)
 * - character: `<characterId>` (the self-introduction story), or `<characterId>-1`
 * - live: `<virtualLiveId>-<part>`, the virtual live's MC parts numbered in setlist order
 */
export type StoryRef =
  | { readonly kind: "event"; readonly eventId: number; readonly episodeNo: number }
  | { readonly kind: "card"; readonly cardEpisodeId: number }
  | { readonly kind: "card"; readonly cardId: number; readonly part: number }
  | { readonly kind: "unit"; readonly chapterId: number; readonly episodeNo: number }
  | { readonly kind: "character"; readonly characterId: number }
  | { readonly kind: "live"; readonly liveId: number; readonly part: number };

const positive = (value: string | undefined): number | null => {
  if (value === undefined || !/^\d{1,9}$/.test(value)) return null;
  const parsed = Number(value);
  return parsed > 0 ? parsed : null;
};

/** The story a URL key names, or null for a malformed key. */
export const parseStoryKey = (kind: string, key: string): StoryRef | null => {
  if (!isStoryKind(kind)) return null;
  const parts = key.split("-");
  if (parts.length > 2) return null;
  const first = positive(parts[0]);
  const second = parts.length === 2 ? positive(parts[1]) : null;
  if (first === null || (parts.length === 2 && second === null)) return null;
  switch (kind) {
    case "event":
      return second === null ? null : { kind, eventId: first, episodeNo: second };
    case "unit":
      return second === null ? null : { kind, chapterId: first, episodeNo: second };
    case "card":
      if (second === null) return { kind, cardEpisodeId: first };
      return second <= 2 ? { kind, cardId: first, part: second } : null;
    case "character":
      return second === null || second === 1 ? { kind, characterId: first } : null;
    case "live":
      return second === null ? null : { kind, liveId: first, part: second };
  }
};

/** A chapter of a story source, in the source's own numbering (1-based). */
export type StoryChapterRef = {
  readonly kind: StoryKind;
  readonly id: number;
  readonly no: number;
};

/**
 * The key of a chapter's reading progress (`local.data.reading`): `<kind>/<id>/<no>`, where `id`
 * is the event, card, unit story chapter, character or virtual live, and `no` the episode number
 * (card: part; live: MC part).
 */
export const readingKey = ({ kind, id, no }: StoryChapterRef): string => `${kind}/${id}/${no}`;

/** The chapter a reading-progress key names, or null. */
export const parseReadingKey = (key: string): StoryChapterRef | null => {
  const [kind, id, no, ...rest] = key.split("/");
  const parsedId = positive(id);
  const parsedNo = positive(no);
  if (rest.length > 0 || !isStoryKind(kind) || parsedId === null || parsedNo === null) return null;
  return { kind, id: parsedId, no: parsedNo };
};

/** The reader's path for a chapter (`/story/<region>/<kind>/<key>`). */
export const storyPath = (region: Region, { kind, id, no }: StoryChapterRef): string =>
  kind === "character"
    ? `/story/${region}/character/${id}`
    : `/story/${region}/${kind}/${id}-${no}`;

// ---- scenario asset paths (bucket-relative) ----

export const eventStoryScenarioPath = (eventAssetbundleName: string, scenarioId: string): string =>
  `event_story/${eventAssetbundleName}/scenario/${scenarioId}.asset`;

export const unitStoryScenarioPath = (chapterAssetbundleName: string, scenarioId: string): string =>
  `scenario/unitstory/${chapterAssetbundleName}/${scenarioId}.asset`;

export const characterProfileScenarioPath = (scenarioId: string): string =>
  `scenario/profile/${scenarioId}.asset`;

/** EN keeps card stories in another folder. */
export const cardStoryScenarioPath = (
  cardAssetbundleName: string,
  scenarioId: string,
  region: Region
): string =>
  `character/${region === "en" ? "member_scenario" : "member"}/${cardAssetbundleName}/${scenarioId}.asset`;

/**
 * The voice bundle of a scenario. Some scenario IDs in the data are wrong; the fixes come from
 * the legacy viewer.
 */
export const scenarioVoiceBundle = (scenarioId: string): string => {
  let result = scenarioId;
  const eventMatch = /event_(\d+)/.exec(result);
  if (eventMatch) {
    const eventNo = Number.parseInt(eventMatch[1], 10);
    if (eventNo > 166 && eventNo < 177)
      result = result.replace(/event_\d+/, `event_${eventNo + 1}`);
  }
  const fixes: Readonly<Record<string, string>> = {
    "★4冬弥・泉_前半": "012043_touya01",
    "★4司・千秋_前半": "013042_tsukasa01",
    "★4類・夏目_後半": "016042_rui02"
  };
  return fixes[result] ?? result;
};

/** What the reader knows of a scenario's characters (master data `character2ds`). */
export type StoryCharacter2d = {
  readonly id: number;
  /** Game character (1–26); null for other characters. */
  readonly characterId: number | null;
  readonly assetName: string | null;
  readonly unit: string | null;
};

/** A game character's costume names its character: `v2_09kohane_school01`, `clb01_21miku`. */
const COSTUME_CHARACTER = /(?:^|_)(\d{2})[a-z]+(?:_|$)/;

/**
 * The characters a scenario names in its cast, with the game character each costume belongs to
 * (other characters' costumes name none).
 */
export const scenarioCharacters = (scenario: unknown): StoryCharacter2d[] => {
  const byId = new Map<number, StoryCharacter2d>();
  for (const appear of objs(obj(scenario)?.AppearCharacters)) {
    const id = num(appear.Character2dId);
    if (id === null || byId.has(id)) continue;
    const match = COSTUME_CHARACTER.exec(str(appear.CostumeType) ?? "");
    const characterId = match ? Number(match[1]) : null;
    byId.set(id, {
      id,
      characterId:
        characterId !== null && characterId >= 1 && characterId <= 26 ? characterId : null,
      assetName: null,
      unit: null
    });
  }
  return [...byId.values()];
};

/**
 * Where a talk's voice may be, in order: the scenario's own voice, then for part voices the
 * speaker's shared folders.
 */
export const talkVoicePaths = (
  scenarioId: string,
  voiceId: string,
  isCardStory: boolean,
  speaker: StoryCharacter2d | undefined
): string[] => {
  const paths = [
    `sound/${isCardStory ? "card_" : ""}scenario/voice/${scenarioVoiceBundle(scenarioId)}/${voiceId}.mp3`
  ];
  if (voiceId.startsWith("partvoice") && speaker?.assetName) {
    const chara = `${speaker.assetName}_${speaker.unit ?? ""}`;
    if (chara.startsWith("v2_") || chara.startsWith("clb")) {
      paths.push(`sound/scenario/voice/part_voice_${chara}/${voiceId}.mp3`);
    } else {
      paths.push(
        `sound/scenario/part_voice/${chara}/${voiceId}.mp3`,
        `sound/scenario/voice/part_voice_${chara}/${voiceId}.mp3`
      );
    }
  }
  return paths;
};

// ---- scenario → lines ----

/** Snippet actions and special effects the text reader reads (scenario-types in live2d-story-player). */
const SNIPPET_TALK = 1;
const SNIPPET_SPECIAL_EFFECT = 6;
const EFFECT_TELOP = 8;
const EFFECT_PLACE_INFO = 18;
const EFFECT_FULL_SCREEN_TEXT = 24;
/** Talks shown as a monologue (lip sync off). */
const LIP_SYNC_MONOLOGUE = 2;

/** One line of a story as the text reader shows it. */
export type StoryLine =
  /** A scene header: a time or a place. */
  | { readonly kind: "scene"; readonly text: string }
  /** Text over the whole screen, or a talk without a speaker. */
  | { readonly kind: "narration"; readonly text: string; readonly voice: readonly string[] }
  | {
      readonly kind: "talk";
      readonly name: string;
      readonly text: string;
      /** Game character (1–26) of the speaker, for the avatar; null for others. */
      readonly characterId: number | null;
      /** Voice paths to try in order; empty without a voice. */
      readonly voice: readonly string[];
      readonly monologue: boolean;
    };

const clean = (value: string): string => value.replaceAll("\r\n", "\n").trim();

/**
 * The lines of a scenario document, in order: scene headers, narration and dialogue. Layout,
 * motion, sound and visual effects are playback only and left out.
 */
export const scenarioLines = (
  scenario: unknown,
  options: { readonly isCardStory: boolean; readonly characters?: readonly StoryCharacter2d[] }
): StoryLine[] => {
  const root = obj(scenario);
  if (root === null) return [];
  const scenarioId = str(root.ScenarioId) ?? "";
  const talks = arr(root.TalkData);
  const effects = arr(root.SpecialEffectData);
  const byId = new Map(
    (options.characters ?? scenarioCharacters(scenario)).map((character) => [
      character.id,
      character
    ])
  );
  const lines: StoryLine[] = [];

  for (const snippet of objs(root.Snippets)) {
    const action = num(snippet.Action);
    const index = num(snippet.ReferenceIndex) ?? -1;
    if (action === SNIPPET_TALK) {
      const talk = obj(talks[index]);
      if (talk === null) continue;
      const body = clean(str(talk.Body) ?? "");
      if (body === "") continue;
      const speakerId = num(objs(talk.TalkCharacters)[0]?.Character2dId);
      const speaker = speakerId === null ? undefined : byId.get(speakerId);
      const voiceId = str(objs(talk.Voices)[0]?.VoiceId);
      const voice = voiceId
        ? talkVoicePaths(scenarioId, voiceId, options.isCardStory, speaker)
        : [];
      const name = clean(str(talk.WindowDisplayName) ?? "");
      lines.push(
        name === ""
          ? { kind: "narration", text: body, voice }
          : {
              kind: "talk",
              name,
              text: body,
              characterId: speaker?.characterId ?? null,
              voice,
              monologue: num(talk.LipSync) === LIP_SYNC_MONOLOGUE
            }
      );
    } else if (action === SNIPPET_SPECIAL_EFFECT) {
      const effect = obj(effects[index]);
      const type = num(effect?.EffectType);
      const value = clean(str(effect?.StringVal) ?? "");
      if (value === "") continue;
      if (type === EFFECT_TELOP || type === EFFECT_PLACE_INFO) {
        lines.push({ kind: "scene", text: value });
      } else if (type === EFFECT_FULL_SCREEN_TEXT) {
        const voiceId = str(effect?.StringValSub);
        lines.push({
          kind: "narration",
          text: value,
          voice: voiceId
            ? [`sound/scenario/voice/${scenarioVoiceBundle(scenarioId)}/${voiceId}.mp3`]
            : []
        });
      }
    }
  }
  return lines;
};

/** Reading progress of a chapter: how far, out of how many lines. */
export type StoryProgress = {
  readonly line: number;
  readonly total: number;
  readonly read: boolean;
  readonly at: number;
};

/**
 * The progress after reaching `line` (0-based) of `total`: never goes back, and the chapter is
 * read once its last line is reached.
 */
export const advanceProgress = (
  previous: StoryProgress | undefined,
  line: number,
  total: number,
  now: number
): StoryProgress => {
  const reached = Math.max(0, Math.min(line, Math.max(0, total - 1)));
  const furthest =
    previous && previous.total === total ? Math.max(previous.line, reached) : reached;
  return {
    line: furthest,
    total,
    read: (previous?.read ?? false) || (total > 0 && furthest >= total - 1),
    at: now
  };
};

/** The share of a chapter read, from 0 to 1. */
export const progressRatio = (progress: StoryProgress | undefined): number =>
  progress === undefined || progress.total <= 0
    ? 0
    : progress.read
      ? 1
      : Math.min(1, (progress.line + 1) / progress.total);
