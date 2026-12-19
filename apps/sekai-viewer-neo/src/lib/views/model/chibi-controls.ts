// The chibi's playback and bone controls in the model viewer's Parameters panel: how fast and
// whether it plays, and a few bones moved on top of the animation's pose each frame (so the
// animation still plays). Pure: `model-runtime.ts` applies them to the Spine skeleton.

/** How the chibi plays. */
export type ChibiPlayback = {
  readonly speed: number;
  readonly paused: boolean;
  readonly loop: boolean;
  readonly flip: boolean;
};

export const defaultPlayback: ChibiPlayback = { speed: 1, paused: false, loop: true, flip: false };
export const MIN_SPEED = 0.25;
export const MAX_SPEED = 2;
/** One frame of the animations, for stepping while paused. */
export const FRAME_SECONDS = 1 / 30;

/** `scale` multiplies the bone's scale; `rotate` adds degrees to its rotation. */
export type BoneKind = "scale" | "rotate";

export type ChibiBoneControl = {
  readonly key: "eyes" | "mouth" | "head" | "body" | "shadow";
  readonly group: "face" | "body";
  readonly labelKey: string;
  /** The bones it moves, by preference: the first the skeleton has. */
  readonly bones: readonly string[];
  readonly kind: BoneKind;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly initial: number;
};
export type ChibiBoneKey = ChibiBoneControl["key"];

export const CHIBI_BONE_CONTROLS: readonly ChibiBoneControl[] = [
  {
    key: "eyes",
    group: "face",
    labelKey: "model.chibi.eyes",
    bones: ["eye_scale"],
    kind: "scale",
    min: 0.5,
    max: 1.5,
    step: 0.05,
    initial: 1
  },
  {
    key: "mouth",
    group: "face",
    labelKey: "model.chibi.mouth",
    bones: ["mouth_scale"],
    kind: "scale",
    min: 0.5,
    max: 2,
    step: 0.05,
    initial: 1
  },
  {
    key: "head",
    group: "body",
    labelKey: "model.chibi.head",
    bones: ["F_head"],
    kind: "rotate",
    min: -30,
    max: 30,
    step: 1,
    initial: 0
  },
  {
    key: "body",
    group: "body",
    labelKey: "model.chibi.body",
    bones: ["F_body", "move_body"],
    kind: "rotate",
    min: -30,
    max: 30,
    step: 1,
    initial: 0
  },
  {
    key: "shadow",
    group: "body",
    labelKey: "model.chibi.shadow",
    bones: ["shadow_scale"],
    kind: "scale",
    min: 0,
    max: 2,
    step: 0.05,
    initial: 1
  }
];

export type ChibiBoneValues = Readonly<Record<ChibiBoneKey, number>>;

export const defaultBoneValues = (): ChibiBoneValues =>
  Object.fromEntries(
    CHIBI_BONE_CONTROLS.map((control) => [control.key, control.initial])
  ) as ChibiBoneValues;

/** A control the skeleton can show, with the bone it moves. */
export type AvailableBoneControl = ChibiBoneControl & { readonly bone: string };

/** The controls whose bones the skeleton has (the older families lack some). */
export const availableBoneControls = (hasBone: (name: string) => boolean): AvailableBoneControl[] =>
  CHIBI_BONE_CONTROLS.flatMap((control) => {
    const bone = control.bones.find(hasBone);
    return bone === undefined ? [] : [{ ...control, bone }];
  });

/** One bone moved on top of the pose. */
export type BoneAdjustment = {
  readonly bone: string;
  readonly kind: BoneKind;
  readonly value: number;
};

/** The moves for the controls away from their defaults. */
export const boneAdjustments = (
  controls: readonly AvailableBoneControl[],
  values: ChibiBoneValues
): BoneAdjustment[] =>
  controls.flatMap(({ key, bone, kind, initial }) =>
    values[key] === initial ? [] : [{ bone, kind, value: values[key] }]
  );

type LocalTransform = { rotation: number; scaleX: number; scaleY: number };

/** Moves a bone's local transform by `kind` and `value`, after the animation posed it. */
export const adjustBone = (bone: LocalTransform, kind: BoneKind, value: number): void => {
  if (kind === "rotate") {
    bone.rotation += value;
  } else {
    bone.scaleX *= value;
    bone.scaleY *= value;
  }
};

export const clampSpeed = (speed: number): number =>
  Math.min(MAX_SPEED, Math.max(MIN_SPEED, Number.isFinite(speed) ? speed : 1));

/** How many controls differ from their defaults (for "Reset all"). */
export const changedControls = (playback: ChibiPlayback, values: ChibiBoneValues): number =>
  (Object.keys(defaultPlayback) as (keyof ChibiPlayback)[]).filter(
    (key) => playback[key] !== defaultPlayback[key]
  ).length +
  CHIBI_BONE_CONTROLS.filter((control) => values[control.key] !== control.initial).length;

/** A slider's value as shown: "120%" for a scale, "-5°" for a rotation, "1.5×" for the speed. */
export const formatControl = (kind: BoneKind | "speed", value: number): string =>
  kind === "rotate"
    ? `${Math.round(value)}°`
    : kind === "scale"
      ? `${Math.round(value * 100)}%`
      : `${Number(value.toFixed(2))}×`;
