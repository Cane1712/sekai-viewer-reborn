import { describe, expect, it } from "vitest";
import type { EventSummary } from "@platform/sekai-domain";
import type { CardListItem } from "#lib/server/loaders/cards.js";

const { buildUpcoming } = await import("./upcoming.js");
type Source = import("./upcoming.js").UpcomingSource;

const now = 1_000_000;
const HOUR = 3_600_000;

const event = (id: number, startAt: number, aggregateAt: number): EventSummary => ({
  id,
  name: `Event ${id}`,
  eventType: "marathon",
  unit: null,
  assetBundleName: `event_${id}`,
  bannerCharacterId: null,
  startAt,
  aggregateAt,
  rankingAnnounceAt: null,
  closedAt: aggregateAt + HOUR
});

const card = (id: number, releaseAt: number): CardListItem => ({
  id,
  prefix: `Card ${id}`,
  assetBundleName: `res${id}`,
  attr: "cool",
  rarity: "rarity_4",
  initialTrained: false,
  characterId: 1,
  releaseAt,
  skillKind: null,
  supportUnit: null
});

const source = (overrides: Partial<Source> = {}): Source => ({
  region: "jp",
  current: null,
  upcomingEvents: [],
  currentGachas: [],
  upcomingGachas: [],
  lives: [],
  upcomingCards: [],
  upcomingSongs: [],
  upcomingBirthdays: [],
  ...overrides
});

describe("buildUpcoming", () => {
  it("lists what has not started, soonest first, each opening its layer", () => {
    const items = buildUpcoming(
      source({
        current: event(1, now - 48 * HOUR, now + 9 * HOUR),
        upcomingEvents: [event(2, now + 10 * HOUR, now + 200 * HOUR)],
        currentGachas: [
          {
            id: 7,
            name: "Gacha 7",
            assetBundleName: null,
            gachaType: null,
            startAt: now - HOUR,
            endAt: now + 3 * HOUR
          }
        ],
        upcomingGachas: [
          {
            id: 8,
            name: "Gacha 8",
            assetBundleName: null,
            gachaType: null,
            startAt: now + 4 * HOUR,
            endAt: now + 99 * HOUR
          }
        ],
        lives: [
          {
            id: 5,
            name: "Live 5",
            assetBundleName: null,
            startAt: null,
            endAt: null,
            showAt: now + 2 * HOUR
          }
        ],
        upcomingSongs: [
          {
            id: 9,
            title: "Song 9",
            assetBundleName: null,
            assetServer: "jp",
            publishedAt: now + 5 * HOUR
          }
        ],
        upcomingBirthdays: [{ characterId: 21, month: 8, day: 31, at: now + 6 * HOUR, daysLeft: 1 }]
      }),
      now
    );
    expect(items.map((item) => [item.kind, item.href])).toEqual([
      // The running event and gacha 7 end in this window, but their ends are not listed: the
      // hero and "Also running" show them.
      ["live", "/live/jp/5"],
      ["gachaStart", "/gacha/jp/8"],
      ["song", "/music/jp/9"],
      ["birthday", "/characters?c=21"],
      ["eventStart", "/event/jp/2"]
    ]);
    expect(items.find((item) => item.kind === "birthday")?.characterIds).toEqual([21]);
    expect(items.find((item) => item.kind === "eventStart")?.name).toBe("Event 2");
  });

  it("groups cards released together", () => {
    const at = now + 3 * HOUR;
    const items = buildUpcoming(
      source({ upcomingCards: [card(12, at), card(11, at), card(20, now + 9 * HOUR)] }),
      now
    );
    expect(items.map((item) => [item.at, item.cards?.map((c) => c.id)])).toEqual([
      [at, [11, 12]],
      [now + 9 * HOUR, [20]]
    ]);
  });

  it("makes one row of items of one kind at the same time, counted once toward the cap", () => {
    const gacha = (id: number, startAt: number) => ({
      id,
      name: `Gacha ${id}`,
      assetBundleName: null,
      gachaType: null,
      startAt,
      endAt: now + 99 * HOUR
    });
    const items = buildUpcoming(
      source({
        upcomingGachas: [
          gacha(9, now + HOUR),
          ...[3, 4, 5, 6, 7, 8].map((id) => gacha(id, now + 2 * HOUR))
        ],
        upcomingBirthdays: [
          { characterId: 2, month: 12, day: 27, at: now + 5 * HOUR, daysLeft: 1 },
          { characterId: 3, month: 12, day: 27, at: now + 5 * HOUR, daysLeft: 1 }
        ],
        upcomingSongs: [8, 9].map((id) => ({
          id,
          title: `Song ${id}`,
          assetBundleName: null,
          assetServer: "jp",
          publishedAt: now + 6 * HOUR
        }))
      }),
      now,
      3
    );
    expect(
      items.map((item) => [item.kind, item.href, item.count, item.others, item.characterIds])
    ).toEqual([
      ["gachaStart", "/gacha/jp/9", 1, [], undefined],
      [
        "gachaStart",
        "/gacha/jp/3",
        6,
        ["Gacha 4", "Gacha 5", "Gacha 6", "Gacha 7", "Gacha 8"],
        undefined
      ],
      ["birthday", "/characters?c=2", 2, [], [2, 3]]
    ]);
    // Songs released together are one row, named by the first.
    const songs = buildUpcoming(
      source({
        upcomingSongs: [8, 9].map((id) => ({
          id,
          title: `Song ${id}`,
          assetBundleName: null,
          assetServer: "jp",
          publishedAt: now + 6 * HOUR
        }))
      }),
      now
    );
    expect(songs.map((item) => [item.name, item.href, item.count, item.others])).toEqual([
      ["Song 8", "/music/jp/8", 2, ["Song 9"]]
    ]);
  });

  it("drops what is already past and caps the list", () => {
    const items = buildUpcoming(
      source({
        current: event(1, now - 99 * HOUR, now - HOUR),
        lives: [
          {
            id: 1,
            name: "Past",
            assetBundleName: null,
            startAt: null,
            endAt: null,
            showAt: now - HOUR
          },
          ...[2, 3, 4].map((id) => ({
            id,
            name: `Live ${id}`,
            assetBundleName: null,
            startAt: null,
            endAt: null,
            showAt: now + id * HOUR
          }))
        ]
      }),
      now,
      2
    );
    expect(items.map((item) => item.key)).toEqual(["l2", "l3"]);
  });
});
