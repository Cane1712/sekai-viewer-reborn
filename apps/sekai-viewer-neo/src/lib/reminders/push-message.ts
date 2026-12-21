// A reminder sent by sekai-api's push worker, as the service worker shows it
// (docs/cross-repository/web-push-reminders.md in the workspace). The server sends the reminder
// without words; the notification's title and body are written here from strings the page keeps
// for the service worker in the visitor's language (`pushTextKeys`), with English as the fallback.

import englishCommon from "@platform/i18n-source/sekai-viewer-neo/common.json";
import { isRegion } from "@platform/sekai-domain";
import { reminderKinds, type Reminder, type ReminderKind } from "./reminders.js";

/** The cache and request the page keeps the notification strings under. */
export const PUSH_TEXT_CACHE = "neo-push";
export const PUSH_TEXT_URL = "/push-text.json";

/** The message a notification tap sends an open tab: open `href` there. */
export type PushOpenMessage = { readonly type: "neo-push-open"; readonly href: string };

const CHARACTER_COUNT = 26;

/** The strings notifications are written from. */
export const pushTextKeys: readonly string[] = [
  "reminders.eventStart.title",
  "reminders.eventStart.body",
  "reminders.eventEnd.title",
  "reminders.eventEnd.body",
  "reminders.birthday.title",
  "reminders.birthday.body",
  "reminders.oshiCard.title",
  "reminders.oshiCard.body",
  "reminders.live.title",
  "reminders.live.bodyUnnamed",
  ...Array.from({ length: CHARACTER_COUNT }, (_, index) => `character.${index + 1}`)
];

const english = englishCommon as Readonly<Record<string, string>>;

/** A page path of this site ("/event/jp/1"), never another origin. */
const isSitePath = (value: unknown): value is string =>
  typeof value === "string" &&
  value.startsWith("/") &&
  !value.startsWith("//") &&
  !value.includes("\\") &&
  value.length <= 512;

const isKind = (value: unknown): value is ReminderKind =>
  typeof value === "string" && (reminderKinds as readonly string[]).includes(value);

const nullableId = (value: unknown): number | null | undefined =>
  value === null
    ? null
    : Number.isSafeInteger(value) && (value as number) > 0
      ? (value as number)
      : undefined;

/** The reminder in a push message's JSON, or null when it is not one this version knows. */
export const parsePushReminder = (data: unknown): Reminder | null => {
  if (typeof data !== "object" || data === null) return null;
  const value = data as Record<string, unknown>;
  const characterId = nullableId(value.characterId ?? null);
  if (
    value.v !== 1 ||
    typeof value.key !== "string" ||
    value.key.length === 0 ||
    value.key.length > 128 ||
    !isKind(value.kind) ||
    typeof value.at !== "number" ||
    !Number.isFinite(value.at) ||
    !(value.region === null || value.region === undefined || isRegion(value.region)) ||
    !isSitePath(value.href) ||
    !(value.name === null || value.name === undefined || typeof value.name === "string") ||
    characterId === undefined
  ) {
    return null;
  }
  return {
    key: value.key,
    kind: value.kind,
    at: value.at,
    region: value.region ?? null,
    href: value.href,
    name: typeof value.name === "string" ? value.name.slice(0, 200) : null,
    characterId
  };
};

/** Fills `{name}` placeholders; one without a value stays as it is. */
const fill = (template: string, values: Readonly<Record<string, string>>): string =>
  template.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);

/** A notification's words for `reminder`, from `messages` (the visitor's language) or English. */
export const pushNotificationText = (
  messages: Readonly<Record<string, string>> | null,
  reminder: Reminder
): { title: string; body: string } => {
  const message = (key: string): string => {
    const value = messages?.[key];
    return typeof value === "string" && value !== "" ? value : (english[key] ?? key);
  };
  const character = reminder.characterId ? message(`character.${reminder.characterId}`) : "—";
  const server = reminder.region?.toUpperCase() ?? "";
  const name = reminder.name ?? "";
  switch (reminder.kind) {
    case "eventStart":
    case "eventEnd":
      return {
        title: message(`reminders.${reminder.kind}.title`),
        body: fill(message(`reminders.${reminder.kind}.body`), { name, server })
      };
    case "birthday":
      return {
        title: fill(message("reminders.birthday.title"), { name: character }),
        body: fill(message("reminders.birthday.body"), { name: character })
      };
    case "oshiCard":
      return {
        title: fill(message("reminders.oshiCard.title"), { name: character }),
        body: fill(message("reminders.oshiCard.body"), { card: name, server })
      };
    case "live":
      return {
        title: message("reminders.live.title"),
        body: reminder.name ?? message("reminders.live.bodyUnnamed")
      };
  }
};

/** The open-a-page message of a notification tap, or null for anything else. */
export const readPushOpenMessage = (data: unknown): PushOpenMessage | null => {
  if (typeof data !== "object" || data === null) return null;
  const value = data as Record<string, unknown>;
  return value.type === "neo-push-open" && isSitePath(value.href)
    ? { type: "neo-push-open", href: value.href }
    : null;
};
