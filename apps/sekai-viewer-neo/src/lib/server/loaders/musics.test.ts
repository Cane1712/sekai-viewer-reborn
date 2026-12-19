import type { MasterApi, Query } from "@platform/sekai-domain";
import { afterEach, describe, expect, it } from "vitest";
import { request, resetRequest } from "#lib/test/app-server.js";
import { fetchMusicPage } from "./musics.js";

const song = (id: number, master: number, regions = ["jp", "en"]) => ({
  id,
  title: `Song ${id}`,
  assetbundleName: `jacket_s_${id}`,
  categories: ["mv"],
  tags: ["all", "idol"],
  publishedAt: 1_000 + id,
  difficulties: [{ musicDifficulty: "master", playLevel: master }],
  availableRegions: regions,
  regionLimited: !regions.includes("jp")
});

/** A fake list endpoint over `songs`, paging like the API (at most 100 per page). */
const fakeApi = (songs: ReturnType<typeof song>[]) => {
  const calls: Query[] = [];
  const api: MasterApi = {
    get: (_path, query = {}) => {
      calls.push(query);
      const size = Math.min(100, Number(query.page_size));
      const page = Number(query.page);
      const items = songs.slice((page - 1) * size, page * size);
      return Promise.resolve({
        items,
        pagination: {
          page,
          total: songs.length,
          total_pages: Math.ceil(songs.length / size),
          has_next: page * size < songs.length
        }
      });
    }
  };
  return { api, calls };
};

describe("fetchMusicPage", () => {
  afterEach(resetRequest);

  it("asks for unreleased songs only when the URL asks for them", async () => {
    const { api, calls } = fakeApi([song(1, 26)]);
    await fetchMusicPage(api, "jp");
    request.url = new URL("http://localhost/library?spoiler=1");
    await fetchMusicPage(api, "jp");
    expect(calls.map((query) => query.spoiler)).toEqual([undefined, true]);
  });

  it("passes release order, filters and paging to the API", async () => {
    const { api, calls } = fakeApi([song(1, 26), song(2, 30, ["en", "tw"])]);
    const page = await fetchMusicPage(api, "en", {
      unit: ["light_sound", "piapro"],
      category: ["mv"],
      search: " tell ",
      pageSize: 20
    });
    expect(calls).toEqual([
      {
        tag: "light_music_club,vocaloid",
        category: "mv",
        name: "tell",
        page: 1,
        page_size: 20,
        spoiler: undefined,
        sort_by: "publishedAt",
        sort_order: "desc"
      }
    ]);
    expect(page.items.map((item) => [item.id, item.exclusive, item.assetServer])).toEqual([
      [1, false, "jp"],
      [2, true, "en"]
    ]);
    expect(page.items[0].levels).toEqual({ master: 26 });
  });

  it("sorts by MASTER level across every API page", async () => {
    const songs = Array.from({ length: 250 }, (_, index) => song(index + 1, (index * 7) % 37));
    const { api, calls } = fakeApi(songs);
    const page = await fetchMusicPage(api, "jp", { sort: "master", page: 2, pageSize: 10 });
    expect(calls).toHaveLength(3);
    const levels = songs.map((item) => item.difficulties[0].playLevel).sort((a, b) => b - a);
    expect(page.items.map((item) => item.levels.master)).toEqual(levels.slice(10, 20));
    expect(page).toMatchObject({ total: 250, hasNext: true, page: 2 });
  });
});
