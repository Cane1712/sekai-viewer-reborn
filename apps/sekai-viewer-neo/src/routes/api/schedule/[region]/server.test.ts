import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRequest, request } from "#lib/test/app-server.js";

vi.mock("$app/env/private", () => ({
  SEKAI_MASTER_API_BASE_URL: "https://master.test/api/v1"
}));

const fetchCardPage = vi.hoisted(() => vi.fn());
vi.mock("#lib/server/loaders/cards.js", () => ({ fetchCardPage }));

import { GET } from "./+server.js";

const NOW = Date.parse("2026-12-19T00:00:00.000Z");
const DAY = 86_400_000;

const card = (id: number, releaseAt: number | null) => ({
  id,
  prefix: `Card ${id}`,
  characterId: 1,
  rarity: "rarity_4",
  initialTrained: false,
  attr: "cute",
  assetBundleName: `res${id}`,
  releaseAt,
  skillKind: "score",
  supportUnit: null
});

type Routes = Record<string, unknown>;

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

const call = async (region: string, routes: Routes) => {
  const urls: string[] = [];
  const fetch = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    urls.push(`${url.pathname}${url.search}`);
    const key = url.pathname.replace("/api/v1/", "");
    const body = routes[key];
    if (body instanceof Response) return body;
    return body === undefined ? new Response("{}", { status: 404 }) : json(body);
  });
  const headers: Record<string, string> = {};
  const response = await GET({
    params: { region },
    fetch,
    setHeaders: (values: Record<string, string>) => Object.assign(headers, values)
  } as unknown as Parameters<typeof GET>[0]);
  return { response, headers, urls };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  fetchCardPage.mockResolvedValue({ items: [], total: 0, hasNext: false, page: 1 });
});

afterEach(() => {
  vi.useRealTimers();
  resetRequest();
  fetchCardPage.mockReset();
});

describe("GET /api/schedule/[region]", () => {
  it("answers 404 for an unknown region without asking the API", async () => {
    const fetch = vi.fn();
    await expect(
      GET({
        params: { region: "xx" },
        fetch,
        setHeaders: vi.fn()
      } as unknown as Parameters<typeof GET>[0])
    ).rejects.toMatchObject({ status: 404 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("answers an empty schedule, cached five minutes, when the API has nothing", async () => {
    const { response, headers } = await call("jp", {});
    expect(response.status).toBe(200);
    expect(headers).toEqual({ "cache-control": "public, max-age=300" });
    expect(await response.json()).toEqual({
      region: "jp",
      at: NOW,
      events: [],
      cards: [],
      lives: [],
      birthdays: []
    });
    // The failed requests mark the answer as a fallback for the edge.
    expect(request.locals.edgeCache).toBe("skip");
  });

  it("asks the API wide, with spoilers on", async () => {
    const { urls } = await call("en", {});
    expect(urls).toContain(
      "/api/v1/events/en/list?page=1&page_size=30&spoiler=true&sort_by=startAt&sort_order=desc"
    );
    expect(urls).toContain(
      "/api/v1/virtualLives/en/list?page=1&page_size=10&spoiler=true&sort_by=startAt&sort_order=desc"
    );
    expect(urls).toContain("/api/v1/characterProfiles/en/list?page=1&page_size=30");
    expect(fetchCardPage).toHaveBeenCalledWith(expect.anything(), "en", {
      pageSize: 100,
      sortBy: "releaseAt",
      sortOrder: "desc",
      spoiler: true
    });
  });

  it("keeps events running or starting within two weeks", async () => {
    const { response } = await call("jp", {
      "events/jp/list": {
        items: [
          { id: 1, name: "Running", startAt: NOW - 2 * DAY, aggregateAt: NOW + 3 * DAY },
          { id: 2, name: "Soon", startAt: NOW + 10 * DAY, closedAt: NOW + 20 * DAY },
          { id: 3, name: "Far", startAt: NOW + 20 * DAY, aggregateAt: NOW + 30 * DAY },
          { id: 4, name: "Over", startAt: NOW - 20 * DAY, aggregateAt: NOW - 5 * DAY },
          { id: 5, name: "Just over", startAt: NOW - 9 * DAY, aggregateAt: NOW - DAY / 2 },
          { id: 6, name: "No dates" },
          { name: "No id", startAt: NOW }
        ]
      }
    });
    expect((await response.json()).events).toEqual([
      { id: 1, name: "Running", startAt: NOW - 2 * DAY, endAt: NOW + 3 * DAY },
      { id: 2, name: "Soon", startAt: NOW + 10 * DAY, endAt: NOW + 20 * DAY },
      { id: 5, name: "Just over", startAt: NOW - 9 * DAY, endAt: NOW - DAY / 2 },
      { id: 6, name: "No dates", startAt: null, endAt: null }
    ]);
  });

  it("keeps cards released within two weeks, at most forty, in their fields", async () => {
    const items = [
      card(1, NOW - DAY),
      card(2, NOW + 13 * DAY),
      card(3, NOW + 15 * DAY),
      card(4, null),
      ...Array.from({ length: 50 }, (_, index) => card(100 + index, NOW - 30 * DAY))
    ];
    fetchCardPage.mockResolvedValue({ items, total: items.length, hasNext: false, page: 1 });
    const { response } = await call("jp", {});
    const { cards } = await response.json();
    expect(cards).toHaveLength(40);
    expect(cards.map((entry: { id: number }) => entry.id).slice(0, 3)).toEqual([1, 2, 4]);
    expect(cards.map((entry: { id: number }) => entry.id)).not.toContain(3);
    expect(cards[0]).toEqual({
      id: 1,
      prefix: "Card 1",
      characterId: 1,
      rarity: "rarity_4",
      initialTrained: false,
      attr: "cute",
      assetBundleName: "res1",
      releaseAt: NOW - DAY
    });
  });

  it("lists the next shows of current virtual lives, four lives at most", async () => {
    const lives = [
      { id: 10, name: "Now", startAt: NOW - DAY, endAt: NOW + 5 * DAY },
      { id: 11, name: "Ended", startAt: NOW - 9 * DAY, endAt: NOW - DAY },
      { id: 12, name: "Far", startAt: NOW + 15 * DAY, endAt: NOW + 16 * DAY },
      { id: 13, name: "Open ended" },
      { id: 14, name: "Fourth", startAt: NOW, endAt: NOW + DAY },
      { id: 15, name: "Fifth", startAt: NOW, endAt: NOW + DAY },
      { id: 16, name: "Sixth", startAt: NOW, endAt: NOW + DAY },
      { name: "No id" }
    ];
    const { response, urls } = await call("jp", {
      "virtualLives/jp/list": { items: lives },
      "virtualLives/jp/10/schedules": {
        items: [
          { startAt: NOW + 2 * DAY },
          { startAt: NOW - DAY },
          { startAt: NOW + DAY },
          { startAt: NOW + 20 * DAY },
          {}
        ]
      },
      "virtualLives/jp/13/schedules": { items: [] }
    });
    const body = await response.json();
    expect(body.lives.map((entry: { id: number }) => entry.id)).toEqual([10, 13, 14, 15]);
    expect(body.lives[0]).toEqual({ id: 10, name: "Now", shows: [NOW + DAY, NOW + 2 * DAY] });
    expect(body.lives[1]).toEqual({ id: 13, name: "Open ended", shows: [] });
    // A live whose schedules fail is kept, without shows.
    expect(body.lives[2].shows).toEqual([]);
    expect(urls.filter((url) => url.endsWith("/schedules"))).toHaveLength(4);
  });

  it("reads birthdays from the profiles, skipping unreadable ones", async () => {
    const { response } = await call("jp", {
      "characterProfiles/jp/list": {
        items: [
          { characterId: 1, birthday: "8月11日" },
          { characterId: 2, birthday: "August 27" },
          { characterId: 3, birthday: "unknown" },
          { birthday: "1/1" },
          { characterId: 5 }
        ]
      }
    });
    expect((await response.json()).birthdays).toEqual([
      { characterId: 1, month: 8, day: 11 },
      { characterId: 2, month: 8, day: 27 }
    ]);
  });

  it("rethrows an error that is not an API failure", async () => {
    fetchCardPage.mockRejectedValue(new TypeError("broken"));
    await expect(call("jp", {})).rejects.toThrow("broken");
  });
});
