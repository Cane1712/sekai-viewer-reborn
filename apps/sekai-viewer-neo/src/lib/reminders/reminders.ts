// Settings › Reminders: the public schedule reminders are planned from (`/api/schedule/<region>`)
// and a reminder as sekai-api's push worker sends it. sekai-api plans and sends them
// (docs/cross-repository/web-push-reminders.md in the workspace); the service worker shows them.

import type { Region } from "@platform/sekai-domain";

/** Settings › Reminders' kinds; here rather than in the settings so the service worker can
 * read them without the page's code. */
export const reminderKinds = ["eventStart", "eventEnd", "birthday", "oshiCard", "live"] as const;
export type ReminderKind = (typeof reminderKinds)[number];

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
