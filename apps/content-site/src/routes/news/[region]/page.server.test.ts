import { afterEach, describe, expect, it, vi } from "vitest";

const { loadGameNews } = vi.hoisted(() => ({ loadGameNews: vi.fn() }));
vi.mock("#lib/server/game-news.js", () => ({ loadGameNews }));

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load } from "./+page.server";

const runLoad = async (region: string) =>
  (await load({ params: { region }, locals: {} } as Parameters<typeof load>[0])) as unknown as {
    region: string;
    news: Promise<unknown>;
  };

describe("game news page load", () => {
  it("normalizes the route region and streams the news without awaiting it", async () => {
    let resolveNews: (value: unknown) => void = () => {};
    loadGameNews.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveNews = resolve;
      })
    );

    const result = await runLoad("unsupported");

    expect(loadGameNews).toHaveBeenCalledWith("jp");
    expect(result.region).toBe("jp");
    expect(result.news).toBeInstanceOf(Promise);
    resolveNews({ status: "empty" });
    await expect(result.news).resolves.toEqual({ status: "empty" });
  });

  it("resolves a rejected load to the error state", async () => {
    loadGameNews.mockRejectedValueOnce(new Error("network"));

    await expect((await runLoad("en")).news).resolves.toEqual({ status: "error" });
  });
});

describe("game news page cache", () => {
  afterEach(() => {
    setPageCache("");
  });

  it.each([
    [{ status: "ready", items: [{ id: 1 }] }, undefined],
    [{ status: "empty" }, undefined],
    [{ status: "error" }, "skip"],
    [{ status: "unavailable" }, "skip"]
  ])("marks a %j news page %s", async (result, mark) => {
    setPageCache("true");
    loadGameNews.mockResolvedValueOnce(result);
    const locals: App.Locals = documentLocals();
    await load({ params: { region: "jp" }, locals } as Parameters<typeof load>[0]);
    expect(locals.pageCache).toBe(mark);
  });
});
