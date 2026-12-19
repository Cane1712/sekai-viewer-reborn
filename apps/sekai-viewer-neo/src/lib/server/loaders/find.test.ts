import type { MasterApi } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import { parseAllQuery } from "#lib/views/library/library-query.js";
import { loadAll } from "./find.js";

const recorder = () => {
  const calls: { path: string; query: Record<string, unknown> }[] = [];
  const api: MasterApi = {
    get: async (path, query = {}) => {
      calls.push({ path: path.replace(/\/jp\/list$/, ""), query });
      return { items: [], pagination: { total: 0, page: 1, has_next: false } };
    }
  };
  return { api, calls };
};

const settle = async (sections: object): Promise<void> => {
  await Promise.all(Object.values(sections));
};

describe("loadAll", () => {
  it("asks for a few of every kind without conditions, one request each", async () => {
    const { api, calls } = recorder();
    const { sections, blank } = loadAll(api, "jp", parseAllQuery(new URLSearchParams()));
    await settle(sections);
    expect(blank).toBe(true);
    expect(calls.map((call) => call.path).sort()).toEqual(
      [
        "cards",
        "comics",
        "costume3dOutfits",
        "events",
        "gachas",
        "musics",
        "stamps",
        "virtualLives"
      ].sort()
    );
    expect(calls.find((call) => call.path === "cards")?.query.page_size).toBe(4);
  });

  it("narrows by a character where the API can and leaves the other kinds out", async () => {
    const { api, calls } = recorder();
    const { sections } = loadAll(api, "jp", parseAllQuery(new URLSearchParams("c=20")));
    await settle(sections);
    expect(sections.gacha).toBeNull();
    expect(sections.live).toBeNull();
    expect(sections.comics).toBeNull();
    const query = (path: string) => calls.find((call) => call.path === path)?.query;
    expect(calls).toHaveLength(5);
    expect(query("cards")?.character).toBe("20");
    expect(query("events")?.unit).toBe("school_refusal");
    expect(query("musics")?.tag).toBe("school_refusal");
    expect(query("costume3dOutfits")?.character_id).toBe("20");
    expect(query("stamps")?.character_id).toBe("20");
  });

  it("narrows events by bonus attribute and drops kinds without name search with text", async () => {
    const { api, calls } = recorder();
    const { sections } = loadAll(api, "jp", parseAllQuery(new URLSearchParams("attr=cute&q=x")));
    expect(sections.events).not.toBeNull();
    await settle(sections);
    expect(
      calls.find((call) => call.path === "search/jp" && call.query.type === "events")?.query
    ).toMatchObject({ attr: "cute", q: "x" });
    expect(sections.gacha).toBeNull();
    expect(sections.comics).toBeNull();
    expect(sections.live).not.toBeNull();
  });

  it("searches song, card and event names once across languages for plain text", async () => {
    const calls: { path: string; query: Record<string, unknown> }[] = [];
    const kind = (ids: number[]) => ({
      items: ids.map((id) => ({ id, title: `t${id}`, name: `n${id}`, prefix: `p${id}` })),
      pagination: { total: 9, page: 1, has_next: true }
    });
    const api: MasterApi = {
      get: async (path, query = {}) => {
        calls.push({ path, query });
        return path === "search/tw"
          ? { musics: kind([1, 2, 3, 4]), cards: kind([5, 6, 7, 8]), events: kind([9, 10, 11, 12]) }
          : { items: [], pagination: { total: 0, page: 1, has_next: false } };
      }
    };
    const { sections } = loadAll(api, "tw", parseAllQuery(new URLSearchParams("q=melt")));
    const [songs, events] = await Promise.all([sections.songs, sections.events]);
    await settle(sections);
    const searches = calls.filter((call) => call.path === "search/tw");
    expect(searches).toHaveLength(1);
    expect(searches[0]?.query).toMatchObject({ q: "melt", page_size: 4 });
    expect(calls.some((call) => /^(musics|cards|events)\//.test(call.path))).toBe(false);
    expect(songs?.items.map((song) => song.id)).toEqual([1, 2, 3]);
    expect(events?.total).toBe(9);
  });

  it("searches a section's names with its other conditions", async () => {
    const { api, calls } = recorder();
    const { sections } = loadAll(api, "jp", parseAllQuery(new URLSearchParams("q=miku melt")));
    await settle(sections);
    const searches = calls.filter((call) => call.path === "search/jp");
    expect(searches.find((call) => call.query.type === "musics")?.query).toMatchObject({
      q: "melt",
      tag: "vocaloid"
    });
    expect(searches.find((call) => call.query.type === "cards")?.query).toMatchObject({
      q: "melt",
      character: "21"
    });
    expect(calls.some((call) => /^(musics|cards|events)$/.test(call.path))).toBe(false);
  });

  it("searches each section with what it takes of the text", async () => {
    const calls: { path: string; query: Record<string, unknown> }[] = [];
    const api: MasterApi = {
      get: async (path, query = {}) => {
        calls.push({ path, query });
        return { items: [], pagination: { total: 0, page: 1, has_next: false } };
      }
    };
    const { sections } = loadAll(
      api,
      "tw",
      parseAllQuery(new URLSearchParams("q=happy synthesizer"))
    );
    await settle(sections);
    const searches = calls.filter((call) => call.path === "search/tw");
    expect(searches.find((call) => call.query.type === "musics")?.query).toMatchObject({
      q: "happy synthesizer"
    });
    expect(searches.find((call) => call.query.type === "cards")?.query).toMatchObject({
      attr: "happy",
      q: "synthesizer"
    });
  });
});
