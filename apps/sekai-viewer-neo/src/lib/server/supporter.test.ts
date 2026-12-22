import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  SEKAI_API_BASE_URL: "https://api.test/api/" as string | undefined,
  PAGE_CACHE: "true"
}));
vi.mock("$app/env/private", () => env);

import { MAX_SUPPORTER_BODY_BYTES, forwardSupporter } from "./supporter.js";

const request = (method = "GET", body?: string, headers: Record<string, string> = {}): Request =>
  new Request("https://neo.test/api/account/links", {
    method,
    headers: {
      authorization: "Bearer t",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...headers
    },
    body
  });

beforeEach(() => {
  env.SEKAI_API_BASE_URL = "https://api.test/api/";
});

describe("forwardSupporter", () => {
  it("forwards with the token and answers the payload, never cached", async () => {
    const fetch = vi.fn(async () => Response.json({ status: "success", data: { level: 0 } }));
    const response = await forwardSupporter(fetch, request(), "entitlements");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ level: 0 });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(fetch).toHaveBeenCalledWith("https://api.test/me/entitlements", {
      method: "GET",
      headers: { authorization: "Bearer t", accept: "application/json" },
      body: undefined,
      signal: expect.any(AbortSignal)
    });
  });

  it("forwards a body, and answers nothing where sekai-api does", async () => {
    for (const status of [202, 204]) {
      const fetch = vi.fn(async () => new Response(null, { status }));
      const answer = await forwardSupporter(
        fetch,
        request("POST", '{"email":"a@b.test"}'),
        "links/kofi/start"
      );
      expect(answer.status).toBe(204);
      expect(fetch).toHaveBeenCalledWith(
        "https://api.test/me/links/kofi/start",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({ "content-type": "application/json" }),
          body: '{"email":"a@b.test"}'
        })
      );
    }
  });

  it("passes on the code of a refusal and nothing else", async () => {
    const fetch = vi.fn(async () =>
      Response.json(
        { status: "fail", code: "TOO_MANY_CODES", message: "internal words" },
        { status: 429 }
      )
    );
    const answer = await forwardSupporter(fetch, request("POST", "{}"), "links/kofi/start");
    expect(answer.status).toBe(429);
    expect(await answer.json()).toEqual({ code: "TOO_MANY_CODES" });
    const plain = vi.fn(async () => new Response("<html>", { status: 503 }));
    const down = await forwardSupporter(plain, request(), "links");
    expect(down.status).toBe(503);
    expect(await down.json()).toEqual({ code: null });
  });

  it("forwards to the admin routes, with their answers", async () => {
    const answer = (status: number, body: object) =>
      forwardSupporter(
        vi.fn(async (url) => {
          expect(url).toBe("https://api.test/admin/tickets");
          return Response.json(body, { status });
        }),
        request("POST", "{}"),
        "tickets",
        "admin"
      );
    const made = await answer(201, { status: "success", data: { code: "x" } });
    expect([made.status, await made.json()]).toEqual([200, { code: "x" }]);
    const refused = await answer(403, { status: "fail", code: "NOT_ADMIN" });
    expect([refused.status, await refused.json()]).toEqual([403, { code: "NOT_ADMIN" }]);
  });

  it("refuses what it cannot forward without asking sekai-api", async () => {
    const fetch = vi.fn();
    const status = async (each: Request) => (await forwardSupporter(fetch, each, "links")).status;
    expect(await status(request("GET", undefined, { authorization: "Basic x" }))).toBe(401);
    expect(await status(request("POST", "{}", { "content-type": "text/plain" }))).toBe(415);
    expect(await status(request("POST", "x".repeat(MAX_SUPPORTER_BODY_BYTES + 1)))).toBe(413);
    env.SEKAI_API_BASE_URL = "";
    expect(await status(request())).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("answers 502 for anything else", async () => {
    for (const fetch of [
      vi.fn(async () => new Response(null, { status: 500 })),
      vi.fn(async () => new Response("<html>")),
      vi.fn(async () => {
        throw new Error("offline");
      })
    ]) {
      expect((await forwardSupporter(fetch, request(), "links")).status).toBe(502);
    }
  });
});
