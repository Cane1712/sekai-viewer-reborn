import type { MasterApi } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import { fetchKindPage } from "./events-list.js";

const recorder = () => {
  const calls: { path: string; query: Record<string, unknown> }[] = [];
  const api: MasterApi = {
    get: async (path, query = {}) => {
      calls.push({ path, query });
      const page = { items: [{ id: 1 }], pagination: { total: 1, page: 1, has_next: false } };
      return path.startsWith("search/") ? { cards: page } : page;
    }
  };
  return { api, calls };
};

const readId = (value: unknown) => (value as { id: number }).id;

describe("fetchKindPage", () => {
  it("asks the list without a name", async () => {
    const { api, calls } = recorder();
    const page = await fetchKindPage(api, "jp", "cards", { page: 2, attr: "cute" }, readId);
    expect(calls).toEqual([{ path: "cards/jp/list", query: { page: 2, attr: "cute" } }]);
    expect(page.items).toEqual([1]);
  });

  it("asks the search with the list's filters and sort when there is a name", async () => {
    const { api, calls } = recorder();
    const page = await fetchKindPage(
      api,
      "tw",
      "cards",
      { page: 1, attr: "cute", sort_by: "prefix", sort_order: "asc", name: "enticing" },
      readId
    );
    expect(calls).toEqual([
      {
        path: "search/tw",
        query: {
          page: 1,
          attr: "cute",
          sort_by: "prefix",
          sort_order: "asc",
          cardType: undefined,
          q: "enticing",
          type: "cards"
        }
      }
    ]);
    expect(page.items).toEqual([1]);
  });

  it("sends the card list's type as the search's cardType", async () => {
    const { api, calls } = recorder();
    await fetchKindPage(api, "jp", "cards", { type: "birthday", name: "miku" }, readId);
    expect(calls[0]?.query).toMatchObject({ cardType: "birthday", type: "cards", q: "miku" });
  });
});
