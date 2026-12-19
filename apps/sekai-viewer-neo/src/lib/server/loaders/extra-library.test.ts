import { MasterApiError, type MasterApi, type Query } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import type { ExtraQuery } from "#lib/views/extra/extra-query.js";
import { fetchExtraList, fetchExtraPage } from "./extra-library.js";

type Call = [string, Query | undefined];

const emptyPage = { items: [], pagination: { page: 1, total: 0, has_next: false } };

/** A fake API answering each path from `answers`; a path in `failing` fails like an outage. */
const fakeApi = (answers: Record<string, unknown> = {}, failing: string[] = []) => {
  const calls: Call[] = [];
  const api: MasterApi = {
    get: (path, query) => {
      calls.push([path, query]);
      if (failing.includes(path)) return Promise.reject(new MasterApiError(path, 503, "down"));
      return Promise.resolve((answers[path] ?? emptyPage) as never);
    }
  };
  return { api, calls, paths: () => calls.map(([path]) => path) };
};

const queries: Record<string, ExtraQuery> = {
  fixtures: {
    cat: "fixtures",
    q: "",
    page: 4,
    genre: null,
    sub: null,
    tag: null,
    order: "desc"
  },
  materials: { cat: "materials", q: "", tab: null },
  frames: { cat: "frames" },
  shop: { cat: "shop", q: "", type: null },
  soundtracks: { cat: "soundtracks", q: "", page: 3, category: null },
  missions: { cat: "missions", page: 1, family: "normalMissions", character: 21 },
  news: { cat: "news", q: "", tag: null }
};

describe("fetchExtraList", () => {
  it.each([
    ["fixtures", "mysekaiFixtures/jp/list"],
    ["materials", "mysekaiMaterials/jp/list"],
    ["frames", "mysekaiPhotoDecorations/jp/list"],
    ["shop", "mysekaiShops/jp/list"],
    ["soundtracks", "mysekaiMusicRecords/jp/list"],
    ["missions", "missions/jp/list"],
    ["news", "game-news/jp/list"]
  ])("reads a %s page from %s", async (cat, path) => {
    const { api, paths } = fakeApi();
    const list = await fetchExtraList(api, "jp", queries[cat] as ExtraQuery);

    expect(list.cat).toBe(cat);
    expect(list.page).toMatchObject({ items: [], hasNext: false });
    expect(paths()).toEqual([path]);
  });

  it("keeps the asked page of a paged category", async () => {
    const { api, calls } = fakeApi();
    await fetchExtraList(api, "en", queries.fixtures as ExtraQuery);
    expect(calls[0]).toEqual([
      "mysekaiFixtures/en/list",
      expect.objectContaining({ page: 4, sort_order: "desc" })
    ]);
  });
});

describe("fetchExtraPage", () => {
  it("opens a fixture list on page 1 with the filters", async () => {
    const { api, calls } = fakeApi({
      "mysekaiFixtures/jp/list": {
        items: [{ id: 5, name: "Chair" }],
        pagination: { page: 1, total: 1, has_next: false }
      },
      "mysekaiFixtures/jp/filters": { mainGenres: [{ id: 1, name: "Chairs" }] }
    });
    const data = await fetchExtraPage(api, "jp", queries.fixtures as ExtraQuery);

    expect(data.cat).toBe("fixtures");
    if (data.cat !== "fixtures") throw new Error("expected fixtures");
    expect(data.region).toBe("jp");
    expect(data.query).toMatchObject({ cat: "fixtures", page: 1 });
    expect(data.page.items.map((item) => item.id)).toEqual([5]);
    expect(data.filters?.mainGenres.map((genre) => genre.name)).toEqual(["Chairs"]);
    expect(calls.find(([path]) => path.endsWith("/list"))?.[1]).toMatchObject({ page: 1 });
  });

  it("still lists the fixtures when the filters fail to load", async () => {
    const { api } = fakeApi({}, ["mysekaiFixtures/jp/filters"]);
    const data = await fetchExtraPage(api, "jp", queries.fixtures as ExtraQuery);
    expect(data).toMatchObject({ cat: "fixtures", filters: null });
  });

  it("opens the sound tracks with their categories, or none when those fail", async () => {
    const answers = {
      "mysekaiMusicRecords/tw/filters": { soundTrackCategories: [{ id: 2, name: "Calm" }] }
    };
    const { api } = fakeApi(answers);
    const data = await fetchExtraPage(api, "tw", queries.soundtracks as ExtraQuery);
    expect(data).toMatchObject({
      cat: "soundtracks",
      query: { page: 1 },
      categories: [{ id: 2, name: "Calm" }]
    });

    const failing = fakeApi({}, ["mysekaiMusicRecords/tw/filters"]);
    const fallback = await fetchExtraPage(failing.api, "tw", queries.soundtracks as ExtraQuery);
    expect(fallback).toMatchObject({ cat: "soundtracks", categories: [] });
  });

  it("opens every other category on its list page with the region and the query", async () => {
    const { api } = fakeApi({
      "game-news/kr/list": {
        items: [{ id: 3, title: "Update", informationTag: "update", startAt: 1_000 }]
      }
    });
    const query = queries.news as ExtraQuery;
    const data = await fetchExtraPage(api, "kr", query);

    expect(data).toMatchObject({ region: "kr", cat: "news", query });
    if (data.cat !== "news") throw new Error("expected news");
    expect(data.page.items.map((item) => item.id)).toEqual([3]);
  });

  it("leaves a category without paging as asked and sets page 1 on missions", async () => {
    const { api } = fakeApi();
    const frames = await fetchExtraPage(api, "jp", queries.frames as ExtraQuery);
    expect(frames.query).toEqual({ cat: "frames" });

    const missions = await fetchExtraPage(api, "jp", {
      ...(queries.missions as ExtraQuery),
      page: 6
    } as ExtraQuery);
    expect(missions.query).toMatchObject({ cat: "missions", page: 1 });
  });

  it("lets an API failure of the list itself through", async () => {
    const { api } = fakeApi({}, ["mysekaiShops/jp/list"]);
    await expect(fetchExtraPage(api, "jp", queries.shop as ExtraQuery)).rejects.toBeInstanceOf(
      MasterApiError
    );
  });
});
