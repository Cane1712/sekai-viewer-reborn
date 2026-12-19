// The 26 game characters and the 6 units. IDs, units and colors are the game's master data
// (gameCharacters, gameCharacterUnits); they do not change between regions.

/** Unit codes as the master API sends them (`gameCharacters.unit`, `events.unit`). */
export const unitCodes = [
  "light_sound",
  "idol",
  "street",
  "theme_park",
  "school_refusal",
  "piapro"
] as const;
export type UnitCode = (typeof unitCodes)[number];

/** Short unit keys the viewer apps use in labels and i18n keys (`unit.<key>`). */
export const unitKeyByCode: Readonly<Record<UnitCode, string>> = {
  light_sound: "leoneed",
  idol: "mmj",
  street: "vbs",
  theme_park: "wxs",
  school_refusal: "n25",
  piapro: "piapro"
};

export const unitColorByCode: Readonly<Record<UnitCode, string>> = {
  light_sound: "#4455dd",
  idol: "#88dd44",
  street: "#ee1166",
  theme_park: "#ff9900",
  school_refusal: "#884499",
  piapro: "#33ccbb"
};

export const isUnitCode = (value: unknown): value is UnitCode =>
  typeof value === "string" && (unitCodes as readonly string[]).includes(value);

/** Character IDs by unit, in the game's order; the Virtual Singers are 21–26. */
export const unitMembers: Readonly<Record<UnitCode, readonly number[]>> = {
  light_sound: [1, 2, 3, 4],
  idol: [5, 6, 7, 8],
  street: [9, 10, 11, 12],
  theme_park: [13, 14, 15, 16],
  school_refusal: [17, 18, 19, 20],
  piapro: [21, 22, 23, 24, 25, 26]
};

export const characterIds: readonly number[] = Array.from({ length: 26 }, (_, i) => i + 1);

export const isCharacterId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 26;

/** The unit a character belongs to. */
export const unitOfCharacter = (characterId: number): UnitCode | null =>
  unitCodes.find((unit) => unitMembers[unit].includes(characterId)) ?? null;

export const characterColors: Readonly<Record<number, string>> = {
  1: "#33aaee",
  2: "#ffdd44",
  3: "#ee6666",
  4: "#bbdd22",
  5: "#ffccaa",
  6: "#99ccff",
  7: "#ffaacc",
  8: "#99eedd",
  9: "#ff6699",
  10: "#00bbdd",
  11: "#ff7722",
  12: "#0077dd",
  13: "#ffbb00",
  14: "#ff66bb",
  15: "#33dd99",
  16: "#bb88ee",
  17: "#bb6688",
  18: "#8888cc",
  19: "#ccaa88",
  20: "#ddaacc",
  21: "#33ccbb",
  22: "#ffcc11",
  23: "#ffee11",
  24: "#ffbbcc",
  25: "#dd4444",
  26: "#3366cc"
};

/** A character's color, or the Virtual Singer teal for an unknown ID. */
export const characterColor = (characterId: number | null | undefined): string =>
  (characterId != null ? characterColors[characterId] : undefined) ?? "#33ccbb";

export type MonthDay = { readonly month: number; readonly day: number };

/**
 * A birthday from a character profile. The JP profile writes "8月11日"; other regions write
 * "August 11" or "8/11". Null when it cannot be read.
 */
export const parseBirthday = (value: string | null | undefined): MonthDay | null => {
  const text = value?.trim() ?? "";
  const numeric = /(\d{1,2})\s*[月/.-]\s*(\d{1,2})/.exec(text);
  if (numeric) return validDay(Number(numeric[1]), Number(numeric[2]));
  const months = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec"
  ];
  // A month name (or its first three letters) then the day: "August 27", "Aug. 27th".
  const words = text.toLowerCase().split(/[\s.]+/);
  for (let index = 0; index + 1 < words.length; index += 1) {
    const word = words[index] ?? "";
    const day = /^\d{1,2}/.exec(words[index + 1] ?? "");
    if (!day || word.length < 3 || !/^[a-z]+$/.test(word)) continue;
    const month = months.indexOf(word.slice(0, 3)) + 1;
    return month > 0 ? validDay(month, Number(day[0])) : null;
  }
  return null;
};

const validDay = (month: number, day: number): MonthDay | null =>
  month >= 1 && month <= 12 && day >= 1 && day <= 31 ? { month, day } : null;

const DAY_MS = 86_400_000;

/**
 * Whole days from `now` to the next `birthday` in the calendar of `timeZone` (0 on the day).
 */
export const daysUntil = (birthday: MonthDay, now: number, timeZone = "Asia/Tokyo"): number => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric"
  }).formatToParts(new Date(now));
  const part = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
  const today = Date.UTC(part("year"), part("month") - 1, part("day"));
  let next = Date.UTC(part("year"), birthday.month - 1, birthday.day);
  if (next < today) next = Date.UTC(part("year") + 1, birthday.month - 1, birthday.day);
  return Math.round((next - today) / DAY_MS);
};
