/**
 * Project Sekai scenario (ScenarioSceneData) data contract.
 *
 * Ported from the legacy sekai-viewer `story-scenerio.d.ts` contract; the
 * field-level schema is cross-verified against recovered game code in the
 * pjsk-apk-reverse knowledge base (`jp-6.7.0-scenarioid-bundle-mapping.md`).
 * Unlike the legacy declaration file, this module compiles to runtime values
 * (the enums are used by the player at runtime).
 */

export interface AppearCharacter {
  Character2dId: number;
  CostumeType: string;
}

export enum SnippetAction {
  None = 0,
  Talk = 1,
  /** Change live2d model motion/visibility/position. */
  CharacterLayout = 2,
  InputName = 3,
  /** Change live2d model motion. */
  CharacterMotion = 4,
  Selectable = 5,
  SpecialEffect = 6,
  Sound = 7,
  /** Control model display mode. */
  CharacterLayoutMode = 8
}

export enum SnippetProgressBehavior {
  Now = 0,
  WaitUnitilFinished = 1
}

export interface Snippet {
  Action: SnippetAction;
  ProgressBehavior: SnippetProgressBehavior;
  ReferenceIndex: number;
  Delay: number;
}

export interface TalkCharacter {
  Character2dId: number;
}

export interface Motion {
  Character2dId: number;
  MotionName: string;
  FacialName: string;
  TimingSyncValue: number;
}

export interface Voice {
  Character2dId: number;
  VoiceId: string;
  Volume: number;
}

export interface TalkData {
  TalkCharacters: TalkCharacter[];
  WindowDisplayName: string;
  Body: string;
  TalkTention: number;
  /** A `LipSyncMode`: Text (a line without voice; the mouth moves with the text), Voice, Close. */
  LipSync: number;
  /** A `MotionChangeFactor`: what each motion's `TimingSyncValue` counts. */
  MotionChangeFrom: MotionChangeFactor;
  Motions: Motion[];
  Voices: Voice[];
  Speed: number;
  FontSize: number;
  WhenFinishCloseWindow: number;
  RequirePlayEffect: number;
  EffectReferenceIdx: number;
  RequirePlaySound: number;
  SoundReferenceIdx: number;
}

/**
 * The game's `ScenarioSnippetTalk.MotionChangeFactor` (JP 7.1.1 il2cpp dump): when a talk's
 * motions start.
 */
export enum MotionChangeFactor {
  /** When the shown character count reaches the motion's `TimingSyncValue`. */
  Text = 0,
  /** When the voice has played `TimingSyncValue` seconds. */
  PlayTime = 1
}

/** The game's `LipSyncMode` values (JP 7.1.1 il2cpp dump). */
export enum LipSyncMode {
  /** The mouth moves with the text (a line without voice). */
  Text = 0,
  /** The mouth follows the voice. */
  Voice = 1,
  /** The mouth stays as the motion has it. */
  Close = 2
}

export enum CharacterLayoutType {
  /** Apply motion or expression only (used by CharacterMotion snippets). */
  CharacterMotion = 0,
  /** Apply motion or expression with position change. */
  Motion = 1,
  /** Model appear in the scene, apply motion with position change. */
  Appear = 2,
  /** Model disappear in the scene, apply motion with position change. */
  Clear = 3,
  /** Shake the model horizontally. */
  ShakeX = 4,
  /** Shake the model vertically. */
  ShakeY = 5,
  /** Change only the model's depth (the game's `Layer`). */
  Layer = 6
}

/**
 * The game's `ScenarioCharacterLayout.Side` (JP 7.1.1 il2cpp dump). Over sides stand outside the
 * screen to the left/right; Under sides stand below it.
 */
export enum CharacterLayoutPosition {
  None = 0,
  Left = 1,
  LeftOver = 2,
  LeftInside = 3,
  Center = 4,
  Right = 5,
  RightOver = 6,
  RightInside = 7,
  LeftUnder = 8,
  LeftInsideUnder = 9,
  CenterUnder = 10,
  RightUnder = 11,
  RightInsideUnder = 12
}

/** The game's `LayoutDepthType` (JP 7.1.1 il2cpp dump). */
export enum CharacterLayoutDepthType {
  None = 0,
  /** Topmost, holding the front lock. */
  Front = 1,
  /** Bottom, holding the back lock. */
  Back = 2,
  /** Drop the model's lock. */
  Reset = 3
}

/** The game's `LayoutMoveSpeedType` values (JP 7.1.1 il2cpp dump): Normal is 0. */
export enum CharacterLayoutMoveSpeedType {
  Normal = 0,
  Fast = 1,
  Slow = 2
}

export interface LayoutData {
  Type: CharacterLayoutType;
  SideFrom: CharacterLayoutPosition;
  SideFromOffsetX: number;
  SideTo: CharacterLayoutPosition;
  SideToOffsetX: number;
  DepthType: CharacterLayoutDepthType;
  Character2dId: number;
  CostumeType: string;
  MotionName: string;
  FacialName: string;
  MoveSpeedType: CharacterLayoutMoveSpeedType;
}

export interface FirstLayoutData {
  Character2dId: number;
  CostumeType: string;
  MotionName: string;
  FacialName: string;
  OffsetX: number;
  PositionSide: number;
}

/**
 * The game's `ScenarioSnippetSpecialEffect.EffectType` values (JP 7.1.1 il2cpp dump). Where our name
 * differs from the game's, the game name is in the comment.
 */
export enum SpecialEffectType {
  None = 0,
  BlackIn = 1,
  BlackOut = 2,
  WhiteIn = 3,
  WhiteOut = 4,
  ShakeScreen = 5,
  ShakeWindow = 6,
  ChangeBackground = 7,
  Telop = 8,
  FlashbackIn = 9,
  FlashbackOut = 10,
  /** Does nothing in the game (7.1.1). */
  ChangeCardStill = 11,
  AmbientColorNormal = 12,
  AmbientColorEvening = 13,
  AmbientColorNight = 14,
  PlayScenarioEffect = 15,
  StopScenarioEffect = 16,
  /** Does nothing in the game (7.1.1). */
  ChangeBackgroundStill = 17,
  PlaceInfo = 18,
  Movie = 19,
  SekaiIn = 20,
  SekaiOut = 21,
  AttachCharacterShader = 22,
  SimpleSelectable = 23,
  FullScreenText = 24,
  StopShakeScreen = 25,
  StopShakeWindow = 26,
  /** Game: SepiaIn. */
  MemoryIn = 27,
  /** Game: SepiaOut. */
  MemoryOut = 28,
  /** Game: LeftIn (side fade). */
  BlackWipeInLeft = 29,
  /** Game: LeftOut (side fade). */
  BlackWipeOutLeft = 30,
  /** Game: RightIn (side fade). */
  BlackWipeInRight = 31,
  /** Game: RightOut (side fade). */
  BlackWipeOutRight = 32,
  /** Game: TopIn (side fade). */
  BlackWipeInTop = 33,
  /** Game: TopOut (side fade). */
  BlackWipeOutTop = 34,
  /** Game: BottomIn (side fade). */
  BlackWipeInBottom = 35,
  /** Game: BottomOut (side fade). */
  BlackWipeOutBottom = 36,
  /** Plays a music video in the game; the player cannot. */
  MusicVideo = 37,
  /** Game: BlurIn (studio camera blur). */
  FullScreenTextShow = 38,
  /** Game: BlurOut (studio camera blur). */
  FullScreenTextHide = 39,
  /** Game: SekaiIn3anv. */
  SekaiInCenter = 40,
  /** Game: SekaiOut3anv. */
  SekaiOutCenter = 41,
  /** Game: CameraMove. */
  ChangeCameraPosition = 42,
  /** Game: CameraZoom. */
  ChangeCameraZoomLevel = 43,
  /** Game: BackGroundBlur. */
  Blur = 44,
  DollyZoom = 45
}

/**
 * Whether a SimpleSelectable effect asks for a choice: as in the game, its StringVal needs at
 * least two `/`-separated parts; with fewer the effect finishes at once and playback goes on.
 */
export const simpleSelectableAsks = (stringVal: string): boolean =>
  stringVal.split("/").length >= 2;

export interface SpecialEffectData {
  EffectType: SpecialEffectType;
  StringVal: string;
  StringValSub: string;
  Duration: number;
  IntVal: number;
}

export enum SeAttachCharacterShaderType {
  None = "none",
  Empty = "",
  Hologram = "hologram",
  Monitor = "monitor",
  Blur = "blur"
}

/**
 * Scenario effect (scenario/effect) categories known to the player. The list
 * mirrors the legacy viewer's animation coverage.
 */
export const SeScenarioEffectType = {
  line: ["line"],
  line_legend: [
    "line_legend",
    "line_legend_02",
    "line_legend_02_akito",
    "line_legend_02_toya",
    "line_legend_02_kohane",
    "line_legend_02_an",
    "line_legend_03_a",
    "line_legend_03_a_white",
    "line_legend_03_b",
    "line_legend_04",
    "line_legend_04_white"
  ],
  kirakira: [
    "kirakira_01",
    "kirakira_01_still_an",
    "kirakira_02",
    "kirakira_02_still",
    "kirakira_03",
    "kirakira_05",
    "kirakira_06_sanrio_c",
    "kirakira_07_toya",
    "kirakira_08_mrmrhouse"
  ],
  black_out: ["black_out", "black_out_02", "black_out_03", "black_out_04"],
  light_up: ["light_up", "light_up_fireworks_01", "light_up_fireworks_02"],
  light_up_legend: ["light_up_legend_01", "light_up_legend_02", "light_up_legend_03"],
  dash_line: ["dash_line_down", "dash_line_l", "dash_line_r", "dash_line_up"]
};

/** The game's `ScenarioSoundPlayMode` values (JP 7.1.1 il2cpp dump). */
export enum SoundPlayMode {
  /** Plays a BGM with a cross-fade, or a one-shot SE. */
  CrossFade = 0,
  /** Plays a BGM with a cross-fade, or a one-shot SE on top of others. */
  Stack = 1,
  /** Fades a looping special SE in, or changes its volume if it already plays. */
  SpecialSePlay = 2,
  /** Fades out and stops a looping special SE. */
  Stop = 3,
  /** Tweens the BGM volume. */
  BgmVolume = 4,
  /** CRI AISAC control value of the BGM. */
  BgmAisacVolume = 5,
  /** CRI block index of the BGM. */
  BgmAisacIndex = 6
}

export interface SoundData {
  PlayMode: SoundPlayMode;
  Bgm: string;
  Se: string;
  Volume: number;
  SeBundleName: string;
  Duration: number;
}

export enum CharacterLayoutMode {
  Normal = 0,
  ThreeModels = 3
}

export interface ScenarioSnippetCharacterLayoutMode {
  CharacterLayoutMode: CharacterLayoutMode;
}

export interface IScenarioData {
  ScenarioId: string;
  AppearCharacters: AppearCharacter[];
  FirstLayout: FirstLayoutData[];
  FirstBgm: string;
  FirstBackground: string;
  FirstCharacterLayoutMode: CharacterLayoutMode;
  Snippets: Snippet[];
  TalkData: TalkData[];
  LayoutData: LayoutData[];
  SpecialEffectData: SpecialEffectData[];
  SoundData: SoundData[];
  NeedBundleNames: string[];
  IncludeSoundDataBundleNames: string[];
  ScenarioSnippetCharacterLayoutModes: ScenarioSnippetCharacterLayoutMode[];
}

/**
 * Cubism model3.json shape the player relies on, with legacy-normalized
 * motion groups. `url` is the model base URL used to resolve relative
 * FileReferences entries.
 */
export interface ILive2DModelMotionRef {
  Name: string;
  File: string;
  FadeInTime: number;
  FadeOutTime: number;
}

export interface ILive2DModelData {
  url?: string;
  FileReferences: {
    Moc: string;
    Physics: string;
    Textures: string[];
    Motions: {
      Motion: ILive2DModelMotionRef[];
      Expression: ILive2DModelMotionRef[];
    };
  };
}

/** One entry of the `live2d/model_list.json` catalog. */
export interface ILive2dModelListElement {
  modelName: string;
  modelBase: string;
  modelPath: string;
  modelFile: string;
}

/** Minimal character2d identity needed to resolve talk names and part voices. */
export interface StoryCharacter2D {
  id: number;
  /** Known values: "game_character" | "mob" | "sub_game_character"; raw mirror data may carry others. */
  characterType: string;
  characterId: number;
  unit?: string;
  assetName?: string;
}

export interface StoryMobCharacter {
  id: number;
  name: string;
}
