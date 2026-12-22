import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ SEKAI_API_BASE_URL: "https://api.test/api/" }));
vi.mock("$app/env/private", () => env);
const skipEdgeCache = vi.hoisted(() => vi.fn());
vi.mock("./page-cache.js", () => ({ skipEdgeCache }));

import { loadPolls } from "./polls.js";

beforeEach(() => {
  env.SEKAI_API_BASE_URL = "https://api.test/api/";
  skipEdgeCache.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("loadPolls", () => {
  it("reads the polls of sekai-api", async () => {
    const fetch = vi.fn(async () => Response.json({ status: "success", data: { polls: [] } }));
    expect(await loadPolls(fetch)).toEqual([]);
    expect(fetch).toHaveBeenCalledWith("https://api.test/polls", expect.anything());
    expect(skipEdgeCache).not.toHaveBeenCalled();
  });

  it("answers null, not for the edge, when they cannot be read", async () => {
    const failing = [
      async () => new Response("x", { status: 404 }),
      async () => Response.json({ status: "success", data: {} }),
      async () => {
        throw new Error("offline");
      }
    ];
    for (const fetch of failing) expect(await loadPolls(fetch)).toBeNull();
    env.SEKAI_API_BASE_URL = "";
    expect(await loadPolls(vi.fn())).toBeNull();
    expect(skipEdgeCache).toHaveBeenCalledTimes(4);
  });
});
