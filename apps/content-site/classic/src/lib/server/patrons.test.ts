import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env/private", () => ({ SEKAI_STRAPI_BASE_URL: "" }));

import { clearPatronCache, loadPatronList, normalizePatron } from "./patrons";

afterEach(() => clearPatronCache());

describe("patron list", () => {
  it("is unavailable without a Strapi base URL", async () => {
    const fetcher = vi.fn();
    expect(await loadPatronList(fetcher as unknown as typeof fetch, "")).toEqual({
      status: "unavailable"
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps the name, tier and an https avatar of each entry", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify([
            {
              id: 1,
              name: " Alpha ",
              tier: "Happy",
              avatarUrl: "https://e.test/a.png",
              email: "x"
            },
            { id: 2, name: "Beta", tier: "Yay", avatarUrl: "http://e.test/b.png" },
            { id: 3, name: "", tier: "Yay" }
          ])
        )
    );
    expect(
      await loadPatronList(fetcher as unknown as typeof fetch, "https://strapi.test/")
    ).toEqual({
      status: "ready",
      patrons: [
        { id: 1, name: "Alpha", tier: "Happy", avatarUrl: "https://e.test/a.png" },
        { id: 2, name: "Beta", tier: "Yay", avatarUrl: null }
      ]
    });
    expect(fetcher).toHaveBeenCalledWith("https://strapi.test/patrons", expect.any(Object));
    expect(normalizePatron(null)).toBeNull();
  });

  it("reports an error and does not cache it", async () => {
    const fetcher = vi.fn(async () => new Response("no", { status: 500 }));
    expect(await loadPatronList(fetcher as unknown as typeof fetch, "https://strapi.test")).toEqual(
      {
        status: "error"
      }
    );
    await Promise.resolve();
    await loadPatronList(fetcher as unknown as typeof fetch, "https://strapi.test");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
