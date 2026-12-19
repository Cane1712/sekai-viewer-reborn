// Motion levels and effects (DESIGN.md › Motion › Levels). A level is a preset of effect
// settings; "custom" uses the visitor's own. The head script in src/app.html applies the
// result before first paint from the same table (`LEVELS` there): a test keeps them equal.

export const motionLevels = ["off", "subtle", "standard", "custom"] as const;
export type MotionLevel = (typeof motionLevels)[number];
/** The saved level; "auto" means the visitor never chose one and the system decides. */
export type StoredMotionLevel = MotionLevel | "auto";

export const fxSwitches = [
  "hits",
  "notes",
  "spread",
  "reveal",
  "wordmark",
  "scroll",
  "layers",
  "press",
  "live"
] as const;
export type FxSwitch = (typeof fxSwitches)[number];

export const introModes = ["off", "session", "load"] as const;
export type IntroMode = (typeof introModes)[number];

export const pageModes = ["wipe", "slide", "fade", "none"] as const;
export type PageMode = (typeof pageModes)[number];

export type MotionFx = { intro: IntroMode; page: PageMode } & Record<FxSwitch, boolean>;

const allOn: Record<FxSwitch, boolean> = {
  hits: true,
  notes: true,
  spread: true,
  reveal: true,
  wordmark: true,
  scroll: true,
  layers: true,
  press: true,
  live: true
};
const allOff: Record<FxSwitch, boolean> = {
  hits: false,
  notes: false,
  spread: false,
  reveal: false,
  wordmark: false,
  scroll: false,
  layers: false,
  press: false,
  live: false
};

export const levelFx: Readonly<Record<Exclude<MotionLevel, "custom">, MotionFx>> = {
  off: { intro: "off", page: "none", ...allOff },
  subtle: { intro: "off", page: "fade", ...allOff, layers: true, press: true },
  standard: { intro: "load", page: "wipe", ...allOn }
};

export const speeds = ["slow", "normal", "fast"] as const;
export type Speed = (typeof speeds)[number];
/** How much longer every animation takes: 0.75× speed is 4/3 the time. */
export const speedScale: Readonly<Record<Speed, number>> = { slow: 4 / 3, normal: 1, fast: 2 / 3 };

export const resolveLevel = (stored: StoredMotionLevel, systemReduce: boolean): MotionLevel =>
  stored === "auto" ? (systemReduce ? "off" : "standard") : stored;

export const resolveFx = (level: MotionLevel, custom: MotionFx): MotionFx =>
  level === "custom" ? custom : levelFx[level];

/**
 * The saved level, reading earlier values too: the three-way setting ("reduce", "full") and
 * "max", which Standard became when it started playing the launch animation on every load.
 */
export const parseStoredLevel = (value: string | null): StoredMotionLevel => {
  if (value === "reduce") return "off";
  if (value === "full" || value === "max") return "standard";
  return (motionLevels as readonly string[]).includes(value ?? "")
    ? (value as MotionLevel)
    : "auto";
};

/** The saved custom effects, each falling back to the standard level's value. */
export const parseCustomFx = (value: string | null): MotionFx => {
  const fallback = { ...levelFx.standard };
  if (value === null) return fallback;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return fallback;
  }
  if (typeof parsed !== "object" || parsed === null) return fallback;
  const record = parsed as Record<string, unknown>;
  const result: MotionFx = { ...fallback };
  for (const name of fxSwitches) {
    if (typeof record[name] === "boolean") result[name] = record[name];
  }
  if ((introModes as readonly unknown[]).includes(record.intro)) {
    result.intro = record.intro as IntroMode;
  }
  if ((pageModes as readonly unknown[]).includes(record.page))
    result.page = record.page as PageMode;
  return result;
};

/** What goes on <html>: `data-motion`, `data-fx` (the switches that are on), `data-page`, `data-intro`. */
export const motionAttributes = (level: MotionLevel, fx: MotionFx) => ({
  motion: level === "off" ? "reduce" : "full",
  fx: fxSwitches.filter((name) => fx[name]).join(" "),
  page: fx.page,
  intro: fx.intro
});
