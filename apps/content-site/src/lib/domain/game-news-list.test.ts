import { describe, expect, it } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES as AUTO } from "@platform/ui-shell/date-time-format";
import type { GameNewsItem } from "#lib/server/game-news.js";
import {
  GAME_NEWS_PAGE_SIZE,
  formatGameNewsPeriod,
  gameNewsFilters,
  getGameNewsPage,
  getGameNewsPageCount,
  selectGameNews
} from "./game-news-list";

// Local-time dates, so the expected month/day strings hold in every time zone.
const localNoon = (year: number, monthIndex: number, day: number): number =>
  new Date(year, monthIndex, day, 12).getTime();
const now = localNoon(2026, 11, 6);

const item = (
  id: number,
  informationTag: GameNewsItem["informationTag"],
  startAt: number
): GameNewsItem => ({
  id,
  seq: id,
  displayOrder: null,
  bannerAssetbundleName: null,
  informationType: "normal",
  informationTag,
  browseType: "internal",
  platform: "all",
  title: `News ${id}`,
  path: "",
  startAt,
  endAt: null,
  region: "jp",
  target: { kind: "none", reason: "invalid-path" },
  internalUrl: null,
  externalUrl: null,
  internalUrlKind: "none",
  externalUrlKind: "none"
});

describe("gameNewsFilters", () => {
  it("puts All before the seven in-game tags", () => {
    expect(gameNewsFilters).toEqual([
      "all",
      "information",
      "event",
      "gacha",
      "music",
      "campaign",
      "bug",
      "update"
    ]);
  });
});

describe("selectGameNews", () => {
  const items = [
    item(1, "event", now - 2_000),
    item(2, "bug", now - 1_000),
    item(3, "event", now),
    item(4, "gacha", now + 1)
  ];

  it("keeps every tag under All, newest first, without future items", () => {
    expect(selectGameNews(items, "all", false, now).map(({ id }) => id)).toEqual([3, 2, 1]);
  });

  it("keeps only the chosen tag", () => {
    expect(selectGameNews(items, "event", false, now).map(({ id }) => id)).toEqual([3, 1]);
    expect(selectGameNews(items, "update", false, now)).toEqual([]);
  });

  it("shows future items when asked", () => {
    expect(selectGameNews(items, "all", true, now).map(({ id }) => id)).toEqual([4, 3, 2, 1]);
  });

  it("does not reorder the source list", () => {
    selectGameNews(items, "all", true, now);
    expect(items.map(({ id }) => id)).toEqual([1, 2, 3, 4]);
  });
});

describe("game news pages", () => {
  it("counts at least one page", () => {
    expect(getGameNewsPageCount(0)).toBe(1);
    expect(getGameNewsPageCount(GAME_NEWS_PAGE_SIZE)).toBe(1);
    expect(getGameNewsPageCount(GAME_NEWS_PAGE_SIZE + 1)).toBe(2);
  });

  it("slices one-based pages", () => {
    const values = Array.from({ length: 12 }, (_, index) => index);
    expect(getGameNewsPage(values, 1)).toEqual(values.slice(0, 10));
    expect(getGameNewsPage(values, 2)).toEqual([10, 11]);
  });
});

describe("formatGameNewsPeriod", () => {
  const start = localNoon(2026, 10, 30);

  it("shows the start and end in short form", () => {
    expect(
      formatGameNewsPeriod(start, localNoon(2026, 11, 10), "en-US", AUTO, "Permanent", now)
    ).toEqual({ start: "11/30", end: "12/10", endIsDate: true });
  });

  it("shows the start alone without an end", () => {
    expect(formatGameNewsPeriod(start, null, "en-US", AUTO, "Permanent", now)).toEqual({
      start: "11/30",
      end: null,
      endIsDate: false
    });
  });

  it("names a far-future placeholder end as permanent", () => {
    expect(
      formatGameNewsPeriod(start, localNoon(2099, 5, 1), "en-US", AUTO, "Permanent", now)
    ).toEqual({
      start: "11/30",
      end: "Permanent",
      endIsDate: false
    });
  });

  it("adds the year outside the current one", () => {
    expect(
      formatGameNewsPeriod(localNoon(2025, 5, 15), null, "en-US", AUTO, "Permanent", now)?.start
    ).toBe("06/15/2025");
  });

  it("returns null when the start is not a date", () => {
    expect(formatGameNewsPeriod(Number.NaN, null, "en-US", AUTO, "Permanent", now)).toBeNull();
  });
});
