import { isHttpError } from "@sveltejs/kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  fetchCostumeListPage: vi.fn(),
  fetchCostumeOutfitDetail: vi.fn(),
  fetchMissionCharacterOptions: vi.fn()
}));
vi.mock("#lib/server/costumes.js", () => ({
  fetchCostumeListPage: server.fetchCostumeListPage,
  fetchCostumeOutfitDetail: server.fetchCostumeOutfitDetail
}));
vi.mock("#lib/server/mission-characters.js", () => ({
  fetchMissionCharacterOptions: server.fetchMissionCharacterOptions
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://master-api.test" }));

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load as loadDetail } from "../costume/[region]/[id]/+page.server";
import { load as loadList } from "./[region]/+page.server";
import { GET } from "./[region]/data/+server";

type Loaded<T extends (...args: never[]) => unknown> = Exclude<Awaited<ReturnType<T>>, void>;
const list = async (region: string, search = "") =>
  (await loadList({
    params: { region },
    url: new URL(`https://site.test/costumes/${region}${search}`),
    locals: {}
  } as never)) as Loaded<typeof loadList>;
const detail = async (region: string, id: string, search = "") =>
  (await loadDetail({
    params: { region, id },
    url: new URL(`https://site.test/costume/${region}/${id}${search}`),
    locals: {}
  } as never)) as Loaded<typeof loadDetail>;

beforeEach(() => {
  vi.resetAllMocks();
  server.fetchMissionCharacterOptions.mockResolvedValue([{ id: 1, name: "Ichika" }]);
});

describe("costume list loader", () => {
  it("streams the page for the URL's filters", async () => {
    const page = { items: [{ id: 11 }], pagination: {} };
    server.fetchCostumeListPage.mockResolvedValueOnce(page);

    const data = await list("tw", "?name=star&rarity=rare&character=3&spoiler=true");

    expect(data.region).toBe("tw");
    expect(data.query).toEqual({
      name: "star",
      rarity: "rare",
      characterId: 3,
      sortOrder: "asc",
      spoiler: true
    });
    await expect(data.catalogue).resolves.toBe(page);
    await expect(data.characters).resolves.toEqual([{ id: 1, name: "Ichika" }]);
  });

  it("resolves failures to null", async () => {
    server.fetchCostumeListPage.mockRejectedValueOnce(new Error("offline"));
    server.fetchMissionCharacterOptions.mockRejectedValueOnce(new Error("offline"));

    const data = await list("xx");

    expect(data.region).toBe("jp");
    await expect(data.catalogue).resolves.toBeNull();
    await expect(data.characters).resolves.toBeNull();
  });
});

describe("costume list data endpoint", () => {
  const get = (search: string) =>
    GET({
      params: { region: "kr" },
      url: new URL(`https://site.test/costumes/kr/data${search}`)
    } as never);

  it("returns the requested page", async () => {
    server.fetchCostumeListPage.mockResolvedValueOnce({ items: [], pagination: {} });

    const response = await get("?page=3&rarity=normal");

    expect(response.status).toBe(200);
    expect(server.fetchCostumeListPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "kr",
      { name: "", rarity: "normal", characterId: null, sortOrder: "asc", spoiler: false },
      3
    );
  });

  it("reports a failure", async () => {
    server.fetchCostumeListPage.mockRejectedValueOnce(new Error("offline"));

    expect((await get("")).status).toBe(500);
  });
});

describe("costume detail loader", () => {
  it("streams the outfit and its character names", async () => {
    server.fetchCostumeOutfitDetail.mockResolvedValueOnce({ id: 11 });

    const data = await detail("cn", "11");

    expect(data.region).toBe("cn");
    expect(data.id).toBe("11");
    await expect(data.payload).resolves.toEqual({ status: "ready", item: { id: 11 } });
    expect(server.fetchCostumeOutfitDetail).toHaveBeenCalledWith(
      "https://master-api.test",
      "cn",
      11,
      false
    );
  });

  it("asks for unpublished costumes when the page carries spoiler=true", async () => {
    server.fetchCostumeOutfitDetail.mockResolvedValueOnce({ id: 11 });

    await (
      await detail("jp", "11", "?spoiler=true")
    ).payload;

    expect(server.fetchCostumeOutfitDetail).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      11,
      true
    );
  });

  it("reports an unknown outfit and a failure", async () => {
    server.fetchCostumeOutfitDetail.mockResolvedValueOnce(null);
    await expect((await detail("jp", "12")).payload).resolves.toEqual({
      status: "notFound",
      item: null
    });

    server.fetchCostumeOutfitDetail.mockRejectedValueOnce(new Error("offline"));
    await expect((await detail("jp", "11")).payload).resolves.toEqual({
      status: "error",
      item: null
    });
  });

  it.each(["0", "-1", "abc", "0x10", "1e2", "012", " 1", "99999999999999999999", ""])(
    "answers 404 without an upstream call for the malformed id %j",
    async (id) => {
      await expect(Promise.resolve().then(() => detail("jp", id))).rejects.toSatisfy((e) =>
        isHttpError(e, 404)
      );
      expect(server.fetchCostumeOutfitDetail).not.toHaveBeenCalled();
      expect(server.fetchMissionCharacterOptions).not.toHaveBeenCalled();
    }
  );

  it("still loads when the character names fail", async () => {
    server.fetchCostumeOutfitDetail.mockResolvedValueOnce({ id: 11 });
    server.fetchMissionCharacterOptions.mockRejectedValueOnce(new Error("offline"));

    await expect((await detail("jp", "11")).characters).resolves.toBeNull();
  });
});

describe("costume page cache", () => {
  const withLocals = async (run: (locals: App.Locals) => unknown) => {
    const locals: App.Locals = documentLocals();
    await run(locals);
    return locals;
  };
  const listLocals = (search = "") =>
    withLocals((locals) =>
      loadList({
        params: { region: "jp" },
        url: new URL(`https://site.test/costumes/jp${search}`),
        locals
      } as never)
    );
  const detailLocals = () =>
    withLocals((locals) =>
      loadDetail({
        params: { region: "jp", id: "11" },
        url: new URL("https://site.test/costume/jp/11"),
        locals
      } as never)
    );

  beforeEach(() => {
    setPageCache("true");
    server.fetchCostumeListPage.mockResolvedValue({ items: [], pagination: {} });
    server.fetchCostumeOutfitDetail.mockResolvedValue({ id: 11 });
    server.fetchMissionCharacterOptions.mockResolvedValue([{ id: 1, name: "Ichika" }]);
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a fully loaded list and outfit cacheable", async () => {
    expect((await listLocals()).pageCache).toBeUndefined();
    expect((await detailLocals()).pageCache).toBeUndefined();
  });

  it("keeps both out of the cache when the character names lack their units", async () => {
    server.fetchMissionCharacterOptions.mockImplementation(
      async (_baseUrl: string, _region: string, onIncomplete: () => void) => {
        onIncomplete();
        return [{ id: 1, name: "Ichika" }];
      }
    );
    expect((await listLocals()).pageCache).toBe("skip");
    expect((await detailLocals()).pageCache).toBe("skip");
  });

  it("keeps an unknown outfit, a not-found render, out of the cache", async () => {
    server.fetchCostumeOutfitDetail.mockResolvedValue(null);
    expect((await detailLocals()).pageCache).toBe("skip");
  });

  it.each(["?page=abc", "?page=0"])(
    "keeps the non-canonical list address %s out of the cache",
    async (search) => {
      expect((await listLocals(search)).pageCache).toBe("skip");
    }
  );

  it("keeps a list page past the last one out of the cache", async () => {
    expect((await listLocals("?page=9")).pageCache).toBe("skip");
  });
});
