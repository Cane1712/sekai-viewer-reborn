import { json } from "@sveltejs/kit";
import {
  num,
  objs,
  parseBirthday,
  str,
  time,
  toEventSummary,
  type EventSummary
} from "@platform/sekai-domain";
import { masterApi, optional, routeRegion } from "#lib/server/api.js";
import { fetchCardPage } from "#lib/server/loaders/cards.js";
import type { Schedule } from "#lib/reminders/reminders.js";
import type { RequestHandler } from "./$types";

// What the browser reminders (src/lib/reminders) and the settings preview need, the same for
// every visitor: the events running or starting within two weeks, the cards released lately or
// within two weeks (unreleased ones included), the next shows of the virtual lives and the
// birthdays. A server's data can hold months of events and cards ahead, so the lists are asked
// for wide and cut to that window. The visitor's data (oshi, viewed events, reminded
// shows) stays in the browser, which picks from this.

const DAY_MS = 86_400_000;
const SHOW_WINDOW = 14 * DAY_MS;
const MAX_LIVES = 4;
const MAX_CARDS = 40;

export const GET: RequestHandler = async ({ params, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const api = masterApi(fetch);
  const now = Date.now();
  const [eventList, cardPage, liveList, profiles] = await Promise.all([
    optional(() =>
      api.get(`events/${region}/list`, {
        page: 1,
        page_size: 30,
        spoiler: true,
        sort_by: "startAt",
        sort_order: "desc"
      })
    ),
    optional(() =>
      fetchCardPage(api, region, {
        pageSize: 100,
        sortBy: "releaseAt",
        sortOrder: "desc",
        spoiler: true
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
    optional(() => api.get(`characterProfiles/${region}/list`, { page: 1, page_size: 30 }))
  ]);

  const lives = objs(liveList?.items)
    .map((live) => ({
      id: num(live.id),
      name: str(live.name) ?? "",
      startAt: time(live.startAt),
      endAt: time(live.endAt)
    }))
    .filter(
      (live): live is { id: number; name: string; startAt: number | null; endAt: number | null } =>
        live.id !== null &&
        (live.endAt ?? Infinity) > now &&
        (live.startAt ?? -Infinity) < now + SHOW_WINDOW
    )
    .slice(0, MAX_LIVES);
  const withShows = await Promise.all(
    lives.map(async (live) => {
      const schedules = await optional(() =>
        api.get(`virtualLives/${region}/${live.id}/schedules`)
      );
      const shows = objs(schedules?.items)
        .map((show) => time(show.startAt))
        .filter((at): at is number => at !== null && at >= now && at < now + SHOW_WINDOW)
        .sort((left, right) => left - right);
      return { id: live.id, name: live.name, shows };
    })
  );

  const schedule: Schedule = {
    region,
    at: now,
    events: objs(eventList?.items)
      .map(toEventSummary)
      .filter((event): event is EventSummary => event !== null)
      .filter(
        (event) =>
          (event.aggregateAt ?? event.closedAt ?? Infinity) > now - DAY_MS &&
          (event.startAt ?? -Infinity) < now + SHOW_WINDOW
      )
      .map((event) => ({
        id: event.id,
        name: event.name,
        startAt: event.startAt,
        endAt: event.aggregateAt ?? event.closedAt
      })),
    cards: (cardPage?.items ?? [])
      .filter((card) => (card.releaseAt ?? -Infinity) < now + SHOW_WINDOW)
      .slice(0, MAX_CARDS)
      .map((card) => ({
        id: card.id,
        prefix: card.prefix,
        characterId: card.characterId,
        rarity: card.rarity,
        initialTrained: card.initialTrained,
        attr: card.attr,
        assetBundleName: card.assetBundleName,
        releaseAt: card.releaseAt
      })),
    lives: withShows,
    birthdays: objs(profiles?.items)
      .map((profile) => {
        const characterId = num(profile.characterId);
        const birthday = parseBirthday(str(profile.birthday));
        return characterId === null || birthday === null ? null : { characterId, ...birthday };
      })
      .filter((birthday) => birthday !== null)
  };
  setHeaders({ "cache-control": "public, max-age=300" });
  return json(schedule);
};
