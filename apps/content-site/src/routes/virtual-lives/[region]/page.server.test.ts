import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@platform/sekai-master-api-sdk", () => ({ getVirtualLivesByRegionList: sdk.list }));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://master-api.test" }));
vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));

import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load } from "./+page.server";

const loadLocals = async (search = "") => {
  const locals: App.Locals = documentLocals();
  await load({
    locals,
    params: { region: "jp" },
    url: new URL(`http://localhost/virtual-lives/jp${search}`)
  } as Parameters<typeof load>[0]);
  return locals;
};

describe("virtual live list page cache", () => {
  beforeEach(() => {
    setPageCache("true");
    sdk.list.mockReset().mockResolvedValue({
      data: { items: [], pagination: { page: 1, page_size: 20, total: 0, total_pages: 0 } }
    });
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a loaded list cacheable, including an empty first page", async () => {
    expect((await loadLocals()).pageCache).toBeUndefined();
    expect((await loadLocals("?page=1")).pageCache).toBeUndefined();
  });

  it("keeps the list out of the cache when it failed", async () => {
    sdk.list.mockResolvedValue({ error: { status: 500 } });
    expect((await loadLocals()).pageCache).toBe("skip");
  });

  it.each(["?page=abc", "?page=0"])(
    "keeps the non-canonical page address %s out of the cache",
    async (search) => {
      expect((await loadLocals(search)).pageCache).toBe("skip");
    }
  );

  it("keeps a page past the last one out of the cache", async () => {
    expect((await loadLocals("?page=9")).pageCache).toBe("skip");
  });
});
