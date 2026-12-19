import { describe, expect, it } from "vitest";
import { defaultPrefs } from "#lib/prefs/prefs.js";
import {
  dueReminders,
  EVENT_END_LEAD_MS,
  GRACE_MS,
  nextReminderAt,
  plannedReminders,
  pruneShown,
  SHOWN_TTL_MS,
  zonedMidnight,
  type ReminderInput,
  type Schedule
} from "./reminders.js";

const HOUR = 3_600_000;
// 2026-12-16 12:00 UTC.
const now = Date.UTC(2026, 11, 16, 12);

const schedule: Schedule = {
  region: "jp",
  at: now,
  events: [
    { id: 231, name: "Next event", startAt: now + 4 * HOUR, endAt: now + 7 * 24 * HOUR },
    { id: 230, name: "Current event", startAt: now - 5 * 24 * HOUR, endAt: now + 3 * HOUR },
    { id: 229, name: "Past event", startAt: now - 12 * 24 * HOUR, endAt: now - 4 * 24 * HOUR }
  ],
  cards: [
    {
      id: 1510,
      prefix: "Next card",
      characterId: 17,
      rarity: "rarity_4",
      attr: "cool",
      assetBundleName: null,
      releaseAt: now + 2 * HOUR
    },
    {
      id: 1509,
      prefix: "Other card",
      characterId: 1,
      rarity: "rarity_4",
      attr: "cute",
      assetBundleName: null,
      releaseAt: now + 2 * HOUR
    },
    {
      id: 1500,
      prefix: "Old card",
      characterId: 17,
      rarity: "rarity_3",
      attr: "pure",
      assetBundleName: null,
      releaseAt: now - 10 * 24 * HOUR
    }
  ],
  lives: [{ id: 300, name: "Live show", shows: [now + 6 * HOUR] }],
  birthdays: [
    { characterId: 17, month: 2, day: 10 },
    { characterId: 1, month: 12, day: 17 }
  ]
};

const input = (overrides: Partial<ReminderInput> = {}): ReminderInput => ({
  switches: { eventStart: true, eventEnd: true, birthday: true, oshiCard: true, live: true },
  region: "jp",
  oshi: [17],
  liveReminders: [`300@${now + 6 * HOUR}`],
  schedules: [schedule],
  timeZone: "Asia/Tokyo",
  ...overrides
});

describe("reminders", () => {
  it("reminds every event's start, and an hour before its end", () => {
    const events = plannedReminders(
      input({ switches: { ...defaultPrefs.reminders, birthday: false } }),
      now
    );
    expect(events.map((r) => [r.key, r.kind, r.at, r.href, r.name, r.region])).toEqual([
      [
        "event-end:jp:230",
        "eventEnd",
        now + 3 * HOUR - EVENT_END_LEAD_MS,
        "/event/jp/230",
        "Current event",
        "jp"
      ],
      ["event-start:jp:231", "eventStart", now + 4 * HOUR, "/event/jp/231", "Next event", "jp"],
      [
        "event-end:jp:231",
        "eventEnd",
        now + 7 * 24 * HOUR - EVENT_END_LEAD_MS,
        "/event/jp/231",
        "Next event",
        "jp"
      ]
    ]);
    const startsOnly = plannedReminders(
      input({ switches: { ...defaultPrefs.reminders, eventEnd: false, birthday: false } }),
      now
    );
    expect(startsOnly.map((r) => r.kind)).toEqual(["eventStart"]);
  });

  it("covers each chosen server's events and cards", () => {
    const tw: Schedule = { ...schedule, region: "tw" };
    const keys = plannedReminders(input({ schedules: [schedule, tw] }), now).map((r) => r.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "event-start:jp:231",
        "event-start:tw:231",
        "oshi-card:jp:1510",
        "oshi-card:tw:1510"
      ])
    );
    // Birthdays and shows are not per server: one each.
    expect(keys.filter((key) => key.startsWith("birthday:"))).toHaveLength(1);
    expect(keys.filter((key) => key.startsWith("live:"))).toHaveLength(1);
    expect(
      plannedReminders(input({ schedules: [tw] }), now).find((r) => r.kind === "oshiCard")?.href
    ).toBe("/card/tw/1510");
  });

  it("reminds an oshi's birthday at midnight in the chosen time zone, this year or next", () => {
    const birthday = plannedReminders(input(), now).find((r) => r.kind === "birthday");
    // 17 (Kanade) on February 10: midnight JST is 15:00 UTC the day before.
    expect(birthday).toMatchObject({
      key: "birthday:17:2027",
      at: Date.UTC(2027, 1, 9, 15),
      href: "/characters?c=17",
      characterId: 17
    });
    const ichika = plannedReminders(input({ oshi: [1] }), now).find((r) => r.kind === "birthday");
    expect(ichika?.at).toBe(Date.UTC(2026, 11, 16, 15));
    expect(ichika?.key).toBe("birthday:1:2026");
  });

  it("computes midnight in a zone with daylight saving", () => {
    expect(zonedMidnight(2026, 7, 1, "America/Los_Angeles")).toBe(Date.UTC(2026, 6, 1, 7));
    expect(zonedMidnight(2026, 12, 1, "America/Los_Angeles")).toBe(Date.UTC(2026, 11, 1, 8));
    expect(zonedMidnight(2026, 12, 1, undefined)).toBe(new Date(2026, 11, 1).getTime());
  });

  it("reminds new cards of the oshi when they come out", () => {
    const cards = plannedReminders(input(), now).filter((r) => r.kind === "oshiCard");
    expect(cards).toEqual([
      expect.objectContaining({
        key: "oshi-card:jp:1510",
        at: now + 2 * HOUR,
        href: "/card/jp/1510",
        name: "Next card"
      })
    ]);
  });

  it("reminds the virtual live shows the visitor asked for", () => {
    const live = plannedReminders(input(), now).find((r) => r.kind === "live");
    expect(live).toMatchObject({
      key: `live:300@${now + 6 * HOUR}`,
      at: now + 6 * HOUR,
      href: "/live/jp/300",
      name: "Live show"
    });
    // Without the schedule the show still reminds, unnamed.
    const unnamed = plannedReminders(input({ schedules: [] }), now);
    expect(unnamed).toEqual([expect.objectContaining({ kind: "live", name: null })]);
  });

  it("plans nothing for switches that are off", () => {
    const off = {
      eventStart: false,
      eventEnd: false,
      birthday: false,
      oshiCard: false,
      live: false
    };
    expect(plannedReminders(input({ switches: off }), now)).toEqual([]);
  });

  it("shows a reminder once when its time comes, within the grace", () => {
    const planned = plannedReminders(input(), now);
    const eventEnd = now + 2 * HOUR;
    expect(nextReminderAt(planned, now)).toBe(eventEnd);
    expect(dueReminders(planned, now, new Set())).toEqual([]);
    const due = dueReminders(planned, eventEnd + 1_000, new Set());
    expect(due.map((r) => r.key).sort()).toEqual(["event-end:jp:230", "oshi-card:jp:1510"]);
    expect(dueReminders(planned, eventEnd + 1_000, new Set(["event-end:jp:230"]))).toHaveLength(1);
    expect(dueReminders(planned, eventEnd + GRACE_MS, new Set())).toEqual([]);
  });

  it("keeps shown keys for a while, then forgets them", () => {
    expect(pruneShown({ a: now, b: now - SHOWN_TTL_MS, c: "x" }, now)).toEqual({ a: now });
    expect(pruneShown(null, now)).toEqual({});
    expect(pruneShown([1], now)).toEqual({});
  });
});
