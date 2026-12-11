import { formatShortDate, isPermanentEnd } from "#lib/domain/home-latest.js";
import type { DateTimeFormatPreferences } from "@platform/ui-shell/date-time-format";
import type { GameNewsItem, GameNewsTag } from "#lib/server/game-news.js";

/** News rows on one page of the Game News list. */
export const GAME_NEWS_PAGE_SIZE = 10;

/** The list's tabs: every item, then one per in-game information tag. */
export const gameNewsFilters = [
  "all",
  "information",
  "event",
  "gacha",
  "music",
  "campaign",
  "bug",
  "update"
] as const satisfies readonly (GameNewsTag | "all")[];
export type GameNewsFilter = (typeof gameNewsFilters)[number];

/**
 * The items under a tab, newest first. Items that start after `nowMs` are spoilers and stay
 * hidden unless `showFuture` is set; an item starting exactly now is shown.
 */
export const selectGameNews = (
  items: readonly GameNewsItem[],
  filter: GameNewsFilter,
  showFuture: boolean,
  nowMs: number = Date.now()
): GameNewsItem[] =>
  items
    .filter((item) => filter === "all" || item.informationTag === filter)
    .filter((item) => showFuture || item.startAt <= nowMs)
    .sort((a, b) => b.startAt - a.startAt);

/** The page count for a number of items; an empty list still has one page. */
export const getGameNewsPageCount = (itemCount: number): number =>
  Math.max(1, Math.ceil(itemCount / GAME_NEWS_PAGE_SIZE));

/** The items on a one-based page. */
export const getGameNewsPage = <T>(items: readonly T[], page: number): T[] =>
  items.slice((page - 1) * GAME_NEWS_PAGE_SIZE, page * GAME_NEWS_PAGE_SIZE);

export type GameNewsPeriod = {
  /** The start in short form. */
  start: string;
  /** The end in short form, the permanent label for a far-future placeholder, or null. */
  end: string | null;
  /** Whether `end` is a real date (and so can carry a machine-readable `datetime`). */
  endIsDate: boolean;
};

/**
 * The short period a news row shows: the start and end, or the start alone when the item has
 * no usable end. Null when the start is not a date.
 */
export const formatGameNewsPeriod = (
  startAt: number,
  endAt: number | null,
  locale: string,
  preferences: DateTimeFormatPreferences,
  permanentLabel: string,
  nowMs: number = Date.now()
): GameNewsPeriod | null => {
  const start = formatShortDate(startAt, locale, preferences, nowMs);
  if (start === null) return null;
  if (endAt !== null && isPermanentEnd(endAt)) {
    return { start, end: permanentLabel, endIsDate: false };
  }
  const end = endAt === null ? null : formatShortDate(endAt, locale, preferences, nowMs);
  return { start, end, endIsDate: end !== null };
};
