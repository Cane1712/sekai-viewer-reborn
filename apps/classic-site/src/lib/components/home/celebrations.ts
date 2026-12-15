// The home page's new year and anniversary headings: a countdown in the days before, a greeting
// in the days after.

export type Celebration =
  | { kind: "newYear"; phase: "countdown" | "greeting"; at: number }
  | { kind: "anniversary"; phase: "countdown" | "greeting"; at: number; ordinal: string };

const DAY_MS = 86_400_000;
const NEW_YEAR_WINDOW_MS = 3 * DAY_MS;
const ANNIVERSARY_WINDOW_MS = 7 * DAY_MS;
/** Project SEKAI launched on 30 September 2020 (JST); the anniversary starts at 00:00 JST. */
const LAUNCH_YEAR = 2020;

const newYearAt = (year: number): number => Date.UTC(year, 0, 1);
const anniversaryAt = (year: number): number => Date.UTC(year, 8, 29, 15);

/** English ordinal ("1st", "2nd", "6th", "11th"), as the heading text takes it. */
export const englishOrdinal = (value: number): string => {
  const lastTwo = value % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${value}th`;
  switch (value % 10) {
    case 1:
      return `${value}st`;
    case 2:
      return `${value}nd`;
    case 3:
      return `${value}rd`;
    default:
      return `${value}th`;
  }
};

const phaseAround = (now: number, at: number, window: number): "countdown" | "greeting" | null => {
  if (now < at && at - now < window) return "countdown";
  if (now >= at && now - at < window) return "greeting";
  return null;
};

export const getCelebrations = (now: number): Celebration[] => {
  const year = new Date(now).getUTCFullYear();
  const celebrations: Celebration[] = [];

  for (const candidate of [year, year + 1]) {
    const at = newYearAt(candidate);
    const phase = phaseAround(now, at, NEW_YEAR_WINDOW_MS);
    if (phase) {
      celebrations.push({ kind: "newYear", phase, at });
      break;
    }
  }

  const at = anniversaryAt(year);
  const phase = phaseAround(now, at, ANNIVERSARY_WINDOW_MS);
  if (phase && year > LAUNCH_YEAR) {
    celebrations.push({
      kind: "anniversary",
      phase,
      at,
      ordinal: englishOrdinal(year - LAUNCH_YEAR)
    });
  }

  return celebrations;
};
