// Virtual lives of the master API (`/virtualLives/{region}/…`): the live, its shows, its setlist,
// the cheer items and the rewards.
import { num, obj, objs, str, time } from "./values.js";

/** A virtual live as lists show it. */
export type VirtualLiveListItem = {
  readonly id: number;
  readonly name: string;
  /** `normal`, `beginner`, `cheerful_carnival`, `streaming`, `solo_virtual_live`… */
  readonly type: string | null;
  readonly assetBundleName: string | null;
  readonly startAt: number | null;
  readonly endAt: number | null;
};

export type VirtualLiveRewardItem = {
  readonly type: string;
  readonly name: string | null;
  readonly quantity: number;
  readonly assetBundleName: string | null;
};

export type VirtualLiveReward = {
  /** The kind of viewing it rewards: the live's own type, or `archive` for a rerun. */
  readonly type: string;
  readonly items: readonly VirtualLiveRewardItem[];
};

/** A weekly show of a beginner live: a weekday and a time of day in the server's time zone. */
export type WeeklyShow = {
  readonly dayOfWeek: number;
  /** Minutes after midnight. */
  readonly start: number;
  readonly end: number;
};

export type VirtualLive = VirtualLiveListItem & {
  /** Game character unit IDs of the performers, in order. */
  readonly characterUnitIds: readonly number[];
  readonly rewards: readonly VirtualLiveReward[];
  /** The song on the big screen while the audience waits. */
  readonly screenMusicId: number | null;
  readonly weeklyShows: readonly WeeklyShow[];
};

export const toVirtualLiveListItem = (value: unknown): VirtualLiveListItem | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    name: str(raw.name) ?? "",
    type: str(raw.virtualLiveType),
    assetBundleName: str(raw.assetbundleName),
    startAt: time(raw.startAt),
    endAt: time(raw.endAt)
  };
};

const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** "20:00:00" as minutes after midnight. */
const minutesOf = (value: string | null): number | null => {
  const match = /^(\d{1,2}):(\d{2})/.exec(value ?? "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

export const toVirtualLive = (value: unknown): VirtualLive | null => {
  const item = toVirtualLiveListItem(value);
  const raw = obj(value);
  if (!item || !raw) return null;
  return {
    ...item,
    characterUnitIds: objs(raw.virtualLiveCharacters)
      .sort((a, b) => (num(a.seq) ?? 0) - (num(b.seq) ?? 0))
      .map((character) => num(character.gameCharacterUnitId))
      .filter((id): id is number => id !== null),
    rewards: objs(raw.virtualLiveRewards).map((reward) => ({
      type: str(reward.virtualLiveType) ?? item.type ?? "normal",
      items: objs(obj(reward.resourceBox)?.details)
        .sort((a, b) => (num(a.seq) ?? 0) - (num(b.seq) ?? 0))
        .map((detail) => ({
          type: str(detail.resourceType) ?? "",
          name: str(detail.resourceName),
          quantity: num(detail.resourceQuantity) ?? 1,
          assetBundleName: str(detail.resourceAssetbundleName)
        }))
        .filter((detail) => detail.type !== "")
    })),
    screenMusicId: num(obj(raw.screenMvMusicVocal)?.musicId),
    weeklyShows: objs(raw.virtualLiveBeginnerSchedules)
      .map((show) => ({
        dayOfWeek: weekdays.indexOf(str(show.dayOfWeek) ?? ""),
        start: minutesOf(str(show.startTime)),
        end: minutesOf(str(show.endTime))
      }))
      .filter(
        (show): show is WeeklyShow =>
          show.dayOfWeek >= 0 && show.start !== null && show.end !== null
      )
  };
};

export type VirtualLiveShow = { readonly startAt: number; readonly endAt: number };

/** The shows of `/virtualLives/{region}/{id}/schedules`, in time order. */
export const toVirtualLiveShows = (value: unknown): VirtualLiveShow[] =>
  objs(value)
    .map((show) => ({ startAt: time(show.startAt), endAt: time(show.endAt) }))
    .filter((show): show is VirtualLiveShow => show.startAt !== null && show.endAt !== null)
    .sort((a, b) => a.startAt - b.startAt);

/**
 * How an MC part's script is stored: `scenario`, the first lives' `mc` JSON asset (PascalCase
 * `*Events` arrays); `timeline`, the `.playable` of `mc_timeline` and `virtual_message` parts,
 * parsed under `__timelineParse`.
 */
export type McFormat = "scenario" | "timeline";

/** The format of a setlist type's MC script, or null for a type without one (songs). */
export const mcFormat = (setlistType: string | null): McFormat | null =>
  setlistType === "mc"
    ? "scenario"
    : setlistType === "mc_timeline" || setlistType === "virtual_message"
      ? "timeline"
      : null;

/** Asset names and voice keys go into paths: letters, digits, `_` and `-` only. */
const SAFE_NAME = /^[A-Za-z0-9_-]+$/;

/** The MC script of a part, in its region's bucket. */
export const mcAssetPath = (format: McFormat, assetBundleName: string): string =>
  format === "scenario"
    ? `virtual_live/mc/scenario/${assetBundleName}/${assetBundleName}.asset`
    : `virtual_live/mc/timeline/${assetBundleName}/${assetBundleName}.playable`;

/** A line's voice, in the same bucket as the script (both formats). */
export const mcVoicePath = (assetBundleName: string, voiceKey: string): string =>
  `virtual_live/mc/voice/${assetBundleName}/${voiceKey}.mp3`;

export type SetlistEntry = {
  readonly id: number;
  readonly kind: "mc" | "song";
  readonly musicId: number | null;
  readonly musicVocalId: number | null;
  /** The script of an MC part that has one to read. */
  readonly mc: { readonly format: McFormat; readonly assetBundleName: string } | null;
};

/** The setlist of `/virtualLives/{region}/{id}/setlists`: songs and MC parts, in order. */
export const toSetlist = (value: unknown): SetlistEntry[] =>
  objs(value)
    .sort((a, b) => (num(a.seq) ?? 0) - (num(b.seq) ?? 0))
    .map((entry) => {
      const id = num(entry.id);
      const type = str(entry.virtualLiveSetlistType) ?? "";
      if (id === null) return null;
      const song = type === "music";
      const format = mcFormat(type);
      const bundle = str(entry.assetbundleName);
      return {
        id,
        kind: song ? ("song" as const) : ("mc" as const),
        musicId: song ? num(entry.musicId) : null,
        musicVocalId: song ? num(entry.musicVocalId) : null,
        mc:
          format !== null && bundle !== null && SAFE_NAME.test(bundle)
            ? { format, assetBundleName: bundle }
            : null
      };
    })
    .filter((entry) => entry !== null);

/** One spoken line of an MC part. */
export type McTalk = {
  /** Seconds from the start of the part. */
  readonly time: number | null;
  /** The speaker's 3D model (`character3ds`, not a game character ID); null when unknown. */
  readonly character3dId: number | null;
  /** The speaker's short name in the script (timeline format only). */
  readonly name: string | null;
  readonly text: string;
  /** The voice file's name (`mcVoicePath`); null without a voice. */
  readonly voiceKey: string | null;
};

const byTime = <T extends { readonly time: number | null }>(lines: T[]): T[] =>
  lines
    .map((line, index) => ({ line, index }))
    .sort(
      (a, b) =>
        (a.line.time ?? Number.POSITIVE_INFINITY) - (b.line.time ?? Number.POSITIVE_INFINITY) ||
        a.index - b.index
    )
    .map((entry) => entry.line);

const cleanText = (value: string | null): string => (value ?? "").replaceAll("\r\n", "\n").trim();

const voiceKeyOf = (value: unknown): string | null => {
  const key = str(value);
  return key !== null && SAFE_NAME.test(key) ? key : null;
};

/**
 * The spoken lines of an MC script, in time order (ties keep the script's order). The stage
 * directions (motions, lights, the audience, staging comments) are left out.
 */
export const mcTalks = (document: unknown, format: McFormat): McTalk[] => {
  const root = obj(document);
  if (root === null) return [];
  if (format === "scenario") {
    return byTime(
      objs(root.characterTalkEvents)
        .map((event) => {
          const id = num(event.Character3dId);
          return {
            time: num(event.Time),
            character3dId: id !== null && id > 0 ? id : null,
            name: null,
            text: cleanText(str(event.Serif)),
            voiceKey: voiceKeyOf(event.VoiceKey)
          };
        })
        .filter((talk) => talk.text !== "")
    );
  }
  const timeline = obj(root.__timelineParse);
  const cast = new Map(
    objs(obj(timeline?.meta)?.characters)
      .map((character) => [str(character.name), num(character.character3dId)] as const)
      .filter((entry): entry is readonly [string, number] => entry[0] !== null && entry[1] !== null)
  );
  return byTime(
    objs(timeline?.events)
      .filter((event) => str(event.type) === "talk")
      .map((event) => {
        const name = str(event.character);
        return {
          time: num(event.start),
          character3dId:
            num(event.character3dId) ?? (name === null ? null : (cast.get(name) ?? null)),
          name,
          text: cleanText(str(event.serif)),
          voiceKey: voiceKeyOf(event.cueName)
        };
      })
      .filter((talk) => talk.text !== "")
  );
};

export type CheerItem = {
  readonly id: number;
  readonly name: string;
  readonly coins: number | null;
  readonly crystals: number | null;
  /** `spread` items cover the whole venue. */
  readonly venueWide: boolean;
  /** Items for one unit or character only. */
  readonly special: boolean;
};

/**
 * The cheer items of `/virtualLives/{region}/{id}/items` that anyone can throw, cheapest first:
 * unit and character items are marked `special`, items one has to own are left out.
 */
export const toCheerItems = (value: unknown): CheerItem[] =>
  objs(value)
    .filter((item) => str(item.virtualItemType) !== "user_owned" && num(item.id) !== null)
    .sort(
      (a, b) =>
        (num(a.costVirtualCoin) ?? 0) - (num(b.costVirtualCoin) ?? 0) ||
        (num(a.seq) ?? 0) - (num(b.seq) ?? 0)
    )
    .map((item) => ({
      id: num(item.id) ?? 0,
      name: str(item.name) ?? "",
      coins: num(item.costVirtualCoin),
      crystals: num(item.costJewel),
      venueWide: str(item.virtualItemCategory) === "spread",
      special: str(item.unit) !== null || num(item.gameCharacterUnitId) !== null
    }))
    .filter((item) => item.name !== "");

/**
 * The character of a game character unit (`/gameCharacterUnits`): units 1–26 are the
 * characters themselves; 27–56 are the six virtual singers (21–26) in each of the five units,
 * five per singer.
 */
export const characterOfUnit = (unitId: number): number | null => {
  if (unitId >= 1 && unitId <= 26) return unitId;
  if (unitId >= 27 && unitId <= 56) return 21 + Math.floor((unitId - 27) / 5);
  return null;
};

/** The offset of `timeZone` from UTC at `at`, in minutes. */
export const zoneOffset = (at: number, timeZone: string): number => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric"
    })
      .formatToParts(at)
      .map((part) => [part.type, Number(part.value)])
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return Math.round((asUtc - Math.floor(at / 60_000) * 60_000) / 60_000);
};

/** The calendar day of `at` in `timeZone`, as "YYYY-MM-DD". */
export const dayKey = (at: number, timeZone: string): string => {
  const date = new Date(at + zoneOffset(at, timeZone) * 60_000);
  return date.toISOString().slice(0, 10);
};

/**
 * The shows of a weekly schedule from `from` for `days` days, as times. Weekdays and times are
 * in `timeZone` (the server's).
 */
export const expandWeeklyShows = (
  weekly: readonly WeeklyShow[],
  from: number,
  days: number,
  timeZone: string
): VirtualLiveShow[] => {
  const shows: VirtualLiveShow[] = [];
  const [year, month, day] = dayKey(from, timeZone).split("-").map(Number);
  for (let offset = 0; offset < days; offset += 1) {
    const midnightUtc = Date.UTC(year, month - 1, day + offset);
    const weekday = new Date(midnightUtc).getUTCDay();
    for (const show of weekly.filter((item) => item.dayOfWeek === weekday)) {
      const local = midnightUtc + show.start * 60_000;
      // The offset at the wall-clock time read as UTC can be the other side of a DST change;
      // a second pass reads it at (about) the real instant.
      const guess = local - zoneOffset(local, timeZone) * 60_000;
      const startAt = local - zoneOffset(guess, timeZone) * 60_000;
      const length =
        (show.end >= show.start ? show.end - show.start : show.end + 1440 - show.start) * 60_000;
      shows.push({ startAt, endAt: startAt + length });
    }
  }
  return shows.filter((show) => show.endAt > from).sort((a, b) => a.startAt - b.startAt);
};

/** The show on stage at `now`, else the next one; null when every show has ended. */
export const nextShow = (shows: readonly VirtualLiveShow[], now: number): VirtualLiveShow | null =>
  shows.find((show) => show.endAt > now) ?? null;

/** Shows grouped by calendar day in `timeZone`, in order. */
export const showsByDay = (
  shows: readonly VirtualLiveShow[],
  timeZone: string
): { readonly day: string; readonly shows: readonly VirtualLiveShow[] }[] => {
  const days = new Map<string, VirtualLiveShow[]>();
  for (const show of shows) {
    const key = dayKey(show.startAt, timeZone);
    days.set(key, [...(days.get(key) ?? []), show]);
  }
  return [...days].map(([day, list]) => ({ day, shows: list }));
};
