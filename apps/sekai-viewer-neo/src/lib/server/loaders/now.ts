import {
  daysUntil,
  eventBonusAttr,
  eventBonusCharacters,
  eventPhase,
  musicAssetServer,
  num,
  objs,
  parseBirthday,
  regionTimeZones,
  str,
  time,
  toEventDeckBonuses,
  toEventSummary,
  toRarityBonuses,
  toRegions,
  type AssetServer,
  type EventSummary,
  type MasterApi,
  type Region
} from "@platform/sekai-domain";
import { listSpoiler, optional } from "../api.js";
import { fetchCardPage } from "./cards.js";

// Now (spec II.1): the current event (or the latest and the next), what runs beside it, the
// characters' birthdays, the week around today for the desktop timeline, and what is announced
// ahead. Gachas and virtual lives are announced ahead in the game and always come; events, cards
// and songs not out yet come only when the visitor chose to see them (settings › Spoilers,
// `listSpoiler`). A few small list pages side by side; no full-list scans.

const DAY_MS = 86_400_000;
/** The desktop timeline: from four days ago to six days ahead. */
const WINDOW_BEFORE = 4 * DAY_MS;
const WINDOW_AFTER = 6 * DAY_MS;
/** Gachas that run longer than this are permanent ones, not "happening now". */
const SHORT_GACHA_MS = 60 * DAY_MS;
const UPCOMING_BIRTHDAY_DAYS = 45;
/** The newest cards: the latest release and the ones announced ahead. */
const CARD_PAGE_SIZE = 16;

export type NowGacha = {
  readonly id: number;
  readonly name: string;
  readonly assetBundleName: string | null;
  readonly gachaType: string | null;
  readonly startAt: number;
  readonly endAt: number;
};

export type NowLive = {
  readonly id: number;
  readonly name: string;
  readonly assetBundleName: string | null;
  readonly startAt: number | null;
  readonly endAt: number | null;
  /** The next show, or the first show in the timeline window. */
  readonly showAt: number | null;
};

export type NowSong = {
  readonly id: number;
  readonly title: string;
  readonly assetBundleName: string | null;
  /** Where its jacket is. */
  readonly assetServer: AssetServer;
  readonly publishedAt: number | null;
};

export type NowBirthday = {
  readonly characterId: number;
  readonly month: number;
  readonly day: number;
  /** Midnight of the birthday in the region's time zone (approximated as its UTC offset). */
  readonly at: number;
  readonly daysLeft: number;
};

const tzOffsetMs = (timeZone: string, at: number): number => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric"
  }).formatToParts(new Date(at));
  const part = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute")
  );
  return local - Math.floor(at / 60_000) * 60_000;
};

const overlaps = (start: number | null, end: number | null, from: number, to: number): boolean =>
  (start ?? -Infinity) < to && (end ?? Infinity) > from;

export const loadNow = async (api: MasterApi, region: Region, now = Date.now()) => {
  const from = now - WINDOW_BEFORE;
  const to = now + WINDOW_AFTER;
  const [eventList, gachaList, liveList, songList, profiles, cardPage] = await Promise.all([
    optional(() =>
      api.get(`events/${region}/list`, {
        page: 1,
        page_size: 8,
        spoiler: listSpoiler(),
        sort_by: "startAt",
        sort_order: "desc"
      })
    ),
    optional(() =>
      api.get(`gachas/${region}/list`, {
        page: 1,
        page_size: 30,
        spoiler: true,
        sort_by: "startAt",
        sort_order: "desc"
      })
    ),
    optional(() =>
      api.get(`virtualLives/${region}/list`, {
        page: 1,
        page_size: 10,
        spoiler: true,
        sort_by: "startAt",
        sort_order: "desc"
      })
    ),
    optional(() =>
      api.get(`musics/${region}/list`, {
        page: 1,
        page_size: 10,
        spoiler: listSpoiler(),
        sort_by: "publishedAt",
        sort_order: "desc"
      })
    ),
    optional(() => api.get(`characterProfiles/${region}/list`, { page: 1, page_size: 30 })),
    optional(() =>
      fetchCardPage(api, region, {
        pageSize: CARD_PAGE_SIZE,
        sortBy: "releaseAt",
        sortOrder: "desc"
      })
    )
  ]);

  // ---- events: the current one, else the latest that started, and the next known ----
  const events = objs(eventList?.items)
    .map(toEventSummary)
    .filter((event): event is EventSummary => event !== null);
  const started = events.filter((event) => eventPhase(event, now) !== "upcoming");
  const current =
    started.find((event) => {
      const phase = eventPhase(event, now);
      return phase === "ongoing" || phase === "aggregating";
    }) ?? null;
  const latest = current ? null : (started[0] ?? null);
  const upcomingEvents = events
    .filter((event) => eventPhase(event, now) === "upcoming")
    .sort((left, right) => (left.startAt ?? 0) - (right.startAt ?? 0));
  const next = upcomingEvents[0] ?? null;
  const hero = current ?? latest;

  // ---- gachas running now (not the permanent ones) and in the timeline window ----
  const gachas = objs(gachaList?.items)
    .map((gacha): NowGacha | null => {
      const id = num(gacha.id);
      const startAt = time(gacha.startAt);
      const endAt = time(gacha.endAt);
      if (id === null || startAt === null || endAt === null) return null;
      if (endAt - startAt > SHORT_GACHA_MS) return null;
      return {
        id,
        name: str(gacha.name) ?? "",
        assetBundleName: str(gacha.assetbundleName),
        gachaType: str(gacha.gachaType),
        startAt,
        endAt
      };
    })
    .filter((gacha): gacha is NowGacha => gacha !== null);
  const currentGachas = gachas.filter((gacha) => gacha.startAt <= now && now < gacha.endAt);
  const upcomingGachas = gachas.filter((gacha) => gacha.startAt > now);
  const windowGachas = gachas.filter((gacha) => overlaps(gacha.startAt, gacha.endAt, from, to));

  // ---- virtual lives: the next show of the ones running in the window ----
  const liveItems = objs(liveList?.items)
    .map((live) => ({
      id: num(live.id),
      name: str(live.name) ?? "",
      assetBundleName: str(live.assetbundleName),
      startAt: time(live.startAt),
      endAt: time(live.endAt)
    }))
    .filter(
      (live): live is Omit<NowLive, "showAt"> =>
        live.id !== null && overlaps(live.startAt, live.endAt, from, to)
    )
    .slice(0, 4);
  // The second round: the hero event's bonus and the shows of the lives, side by side.
  const bonusRequest = hero
    ? optional(() => api.get(`events/${region}/${hero.id}/bonuses`))
    : Promise.resolve(null);
  const livesRequest: Promise<NowLive[]> = Promise.all(
    liveItems.map(async (live) => {
      const schedules = await optional(() =>
        api.get(`virtualLives/${region}/${live.id}/schedules`)
      );
      const shows = objs(schedules?.items)
        .map((show) => time(show.startAt))
        .filter((at): at is number => at !== null)
        .sort((left, right) => left - right);
      const upcoming = shows.find((at) => at >= now);
      const inWindow = shows.find((at) => at >= from && at < to);
      return { ...live, showAt: upcoming ?? inWindow ?? null };
    })
  );
  const [bonusBody, lives] = await Promise.all([bonusRequest, livesRequest]);
  const nextLive =
    lives
      .filter((live) => live.showAt !== null && live.showAt >= now)
      .sort((left, right) => (left.showAt ?? 0) - (right.showAt ?? 0))[0] ?? null;

  // ---- songs: the newest already out, and the ones announced ahead ----
  const songs = objs(songList?.items)
    .map((song) => ({
      id: num(song.id),
      title: str(song.title) ?? "",
      assetBundleName: str(song.assetbundleName),
      assetServer: musicAssetServer(region, toRegions(song.availableRegions)),
      publishedAt: time(song.publishedAt)
    }))
    .filter((song): song is NowSong => song.id !== null);
  const newestSong = songs.find((song) => (song.publishedAt ?? 0) <= now) ?? null;
  const upcomingSongs = songs.filter((song) => (song.publishedAt ?? 0) > now);

  // ---- cards: the ones ahead ----
  const cards = cardPage?.items ?? [];
  const upcomingCards = cards.filter((card) => (card.releaseAt ?? 0) > now);

  // ---- birthdays ----
  const timeZone = regionTimeZones[region];
  const offset = tzOffsetMs(timeZone, now);
  const birthdays: NowBirthday[] = objs(profiles?.items)
    .map((profile) => {
      const characterId = num(profile.characterId);
      const birthday = parseBirthday(str(profile.birthday));
      if (characterId === null || birthday === null) return null;
      const daysLeft = daysUntil(birthday, now, timeZone);
      const localNow = new Date(now + offset);
      const midnight =
        Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate()) +
        daysLeft * DAY_MS -
        offset;
      return { characterId, ...birthday, at: midnight, daysLeft };
    })
    .filter((birthday): birthday is NowBirthday => birthday !== null)
    .sort((left, right) => left.daysLeft - right.daysLeft);

  // The hero event's bonus: "you have N" and the oshi's "bonus character".
  const deck = toEventDeckBonuses(bonusBody?.eventDeckBonuses);

  return {
    region,
    now,
    window: { from, to },
    current,
    latest,
    next,
    upcomingEvents,
    bonus: {
      characters: eventBonusCharacters(deck),
      attr: eventBonusAttr(deck),
      deck,
      rarity: toRarityBonuses(bonusBody?.eventRarityBonusRates)
    },
    timelineEvents: events.filter((event) =>
      overlaps(event.startAt, event.aggregateAt ?? event.closedAt, from, to)
    ),
    currentGachas,
    upcomingGachas,
    windowGachas,
    lives,
    nextLive,
    newestSong,
    upcomingSongs,
    upcomingCards,
    birthdays,
    upcomingBirthdays: birthdays.filter((birthday) => birthday.daysLeft <= UPCOMING_BIRTHDAY_DAYS)
  };
};

export type NowData = Awaited<ReturnType<typeof loadNow>>;
