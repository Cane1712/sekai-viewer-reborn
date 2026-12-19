// Settings › Time and reminders: which browser reminders are due, and when. Pure; the scheduler
// (scheduler.ts) feeds it the visitor's switches, their local data and the public schedule of
// each server they chose (/api/schedule/<region>), and shows a notification for each reminder
// that falls due while a tab is open. Event starts and ends cover every event of those servers;
// new cards, the visitor's oshi; virtual lives, the shows they asked for.

import type { Region, ReminderKind, ReminderPrefs } from "#lib/prefs/prefs.js";

/** The public data reminders are made from (the same for every visitor, edge-cached). */
export type Schedule = {
  readonly region: Region;
  readonly at: number;
  readonly events: readonly {
    readonly id: number;
    readonly name: string;
    readonly startAt: number | null;
    /** End of the ranking period. */
    readonly endAt: number | null;
  }[];
  /** The newest cards by release time, unreleased ones included. */
  readonly cards: readonly {
    readonly id: number;
    readonly prefix: string;
    readonly characterId: number | null;
    readonly rarity: string | null;
    readonly initialTrained?: boolean;
    readonly attr: string | null;
    readonly assetBundleName: string | null;
    readonly releaseAt: number | null;
  }[];
  /** Virtual lives with their shows in the next two weeks. */
  readonly lives: readonly {
    readonly id: number;
    readonly name: string;
    readonly shows: number[];
  }[];
  readonly birthdays: readonly {
    readonly characterId: number;
    readonly month: number;
    readonly day: number;
  }[];
};

export type Reminder = {
  /** Unique per occasion: a reminder with a key already shown is never shown again. */
  readonly key: string;
  readonly kind: ReminderKind;
  readonly at: number;
  /** The server of an event or a card; null for birthdays and shows. */
  readonly region: Region | null;
  /** The page the notification opens. */
  readonly href: string;
  /** The event's, card's or show's name; the character for birthdays and new cards. */
  readonly name: string | null;
  readonly characterId: number | null;
};

export type ReminderInput = {
  readonly switches: ReminderPrefs;
  /** The server in use: virtual live shows open on it. */
  readonly region: Region;
  readonly oshi: readonly number[];
  /** Virtual live shows the visitor asked for, as "liveId@startTime". */
  readonly liveReminders: readonly string[];
  /** The schedule of each server reminders cover (settings › Time and reminders). */
  readonly schedules: readonly Schedule[];
  /** The zone birthdays start in (settings › Time); undefined for the device's own. */
  readonly timeZone: string | undefined;
};

/** Event ends are reminded this long before. */
export const EVENT_END_LEAD_MS = 3_600_000;
/** A reminder still shows when a tab opens this long after its time; later it is skipped. */
export const GRACE_MS = 15 * 60_000;

/** The UTC offset of `timeZone` at `at`, in milliseconds. */
const zoneOffset = (timeZone: string, at: number): number => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric"
  }).formatToParts(new Date(at));
  const part = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second")
  );
  return local - Math.floor(at / 1000) * 1000;
};

/** Midnight starting `year-month-day` in `timeZone` (the device's zone when undefined). */
export const zonedMidnight = (
  year: number,
  month: number,
  day: number,
  timeZone: string | undefined
): number => {
  if (timeZone === undefined) return new Date(year, month - 1, day).getTime();
  const wall = Date.UTC(year, month - 1, day);
  const guess = wall - zoneOffset(timeZone, wall);
  // A daylight-saving change between the guess and the answer moves the offset once more.
  return wall - zoneOffset(timeZone, guess);
};

/** The calendar year of `at` in `timeZone`. */
const yearIn = (at: number, timeZone: string | undefined): number =>
  Number(new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric" }).format(at));

/** Every reminder the visitor's switches and data ask for, from now on (with the grace). */
export const plannedReminders = (input: ReminderInput, now: number): Reminder[] => {
  const { switches, region, schedules } = input;
  const reminders: Reminder[] = [];
  const upcoming = (at: number): boolean => at + GRACE_MS > now;

  for (const schedule of schedules) {
    for (const event of schedule.events) {
      if (switches.eventStart && event.startAt !== null && upcoming(event.startAt)) {
        reminders.push({
          key: `event-start:${schedule.region}:${event.id}`,
          kind: "eventStart",
          at: event.startAt,
          region: schedule.region,
          href: `/event/${schedule.region}/${event.id}`,
          name: event.name,
          characterId: null
        });
      }
      if (switches.eventEnd && event.endAt !== null && event.endAt > now) {
        const at = event.endAt - EVENT_END_LEAD_MS;
        if (!upcoming(at)) continue;
        reminders.push({
          key: `event-end:${schedule.region}:${event.id}`,
          kind: "eventEnd",
          at,
          region: schedule.region,
          href: `/event/${schedule.region}/${event.id}`,
          name: event.name,
          characterId: null
        });
      }
    }
  }

  // Birthdays are the same on every server.
  const birthdays = schedules[0]?.birthdays ?? [];
  if (switches.birthday) {
    for (const characterId of input.oshi) {
      const birthday = birthdays.find((item) => item.characterId === characterId);
      if (!birthday) continue;
      const thisYear = yearIn(now, input.timeZone);
      let year = thisYear;
      let at = zonedMidnight(year, birthday.month, birthday.day, input.timeZone);
      if (!upcoming(at)) {
        year = thisYear + 1;
        at = zonedMidnight(year, birthday.month, birthday.day, input.timeZone);
      }
      reminders.push({
        key: `birthday:${characterId}:${year}`,
        kind: "birthday",
        at,
        region: null,
        href: `/characters?c=${characterId}`,
        name: null,
        characterId
      });
    }
  }

  if (switches.oshiCard && input.oshi.length > 0) {
    for (const schedule of schedules) {
      for (const card of schedule.cards) {
        if (card.releaseAt === null || card.characterId === null) continue;
        if (!input.oshi.includes(card.characterId) || !upcoming(card.releaseAt)) continue;
        reminders.push({
          key: `oshi-card:${schedule.region}:${card.id}`,
          kind: "oshiCard",
          at: card.releaseAt,
          region: schedule.region,
          href: `/card/${schedule.region}/${card.id}`,
          name: card.prefix,
          characterId: card.characterId
        });
      }
    }
  }

  if (switches.live) {
    for (const entry of input.liveReminders) {
      const [idText, atText] = entry.split("@");
      const id = Number(idText);
      const at = Number(atText);
      if (!Number.isSafeInteger(id) || !Number.isFinite(at) || !upcoming(at)) continue;
      reminders.push({
        key: `live:${entry}`,
        kind: "live",
        at,
        region: null,
        href: `/live/${region}/${id}`,
        name:
          schedules
            .find((schedule) => schedule.region === region)
            ?.lives.find((live) => live.id === id)?.name ?? null,
        characterId: null
      });
    }
  }

  return reminders.sort((left, right) => left.at - right.at);
};

/** The reminders to show now: their time has come (within the grace) and none was shown. */
export const dueReminders = (
  reminders: readonly Reminder[],
  now: number,
  shown: ReadonlySet<string>
): Reminder[] =>
  reminders.filter(
    (reminder) => reminder.at <= now && now - reminder.at < GRACE_MS && !shown.has(reminder.key)
  );

/** When the next reminder falls due, or null. */
export const nextReminderAt = (reminders: readonly Reminder[], now: number): number | null =>
  reminders.find((reminder) => reminder.at > now)?.at ?? null;

/** Shown keys are kept this long, then forgotten (every key names a past occasion). */
export const SHOWN_TTL_MS = 60 * 86_400_000;

/** The shown keys still worth keeping, from their stored form (key → when shown). */
export const pruneShown = (stored: unknown, now: number): Record<string, number> => {
  if (typeof stored !== "object" || stored === null || Array.isArray(stored)) return {};
  return Object.fromEntries(
    Object.entries(stored).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === "number" && now - entry[1] < SHOWN_TTL_MS
    )
  );
};
