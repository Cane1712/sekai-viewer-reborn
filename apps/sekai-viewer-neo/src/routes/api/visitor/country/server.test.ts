import { describe, expect, it } from "vitest";
import { GET } from "./+server.js";

const call = (headers: Record<string, string>) =>
  GET({ request: new Request("http://x/api/visitor/country", { headers }) } as never) as Response;

describe("GET /api/visitor/country", () => {
  it("passes Cloudflare's country on, never cached", async () => {
    const response = call({ "cf-ipcountry": "cn" });
    expect(await response.json()).toEqual({ country: "CN" });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("says null for no country or an odd one", async () => {
    expect(await call({}).json()).toEqual({ country: null });
    expect(await call({ "cf-ipcountry": "T1" }).json()).toEqual({ country: null });
  });
});
