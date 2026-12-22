import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  SEKAI_API_BASE_URL: "https://api.test/api/" as string | undefined,
  PAGE_CACHE: "true"
}));
vi.mock("$app/env/private", () => env);

import { MAX_ACCOUNT_BODY_BYTES, forwardAccountData } from "./account.js";

const AUTH = "Bearer eyJ.a-b_c.d~e+f/g=";

const request = (
  method: "GET" | "PUT" | "DELETE",
  options: { auth?: string; body?: string; type?: string } = {}
): Request =>
  new Request("https://neo.test/api/account/data", {
    method,
    headers: {
      ...(options.auth === undefined
        ? { authorization: AUTH }
        : options.auth
          ? { authorization: options.auth }
          : {}),
      ...(method === "PUT" ? { "content-type": options.type ?? "application/json" } : {})
    },
    body: method === "PUT" ? (options.body ?? "{}") : undefined
  });

beforeEach(() => {
  env.SEKAI_API_BASE_URL = "https://api.test/api/";
});

describe("forwardAccountData", () => {
  it("forwards a read with the token and answers the payload, never cached", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ status: "success", data: { data: null, revision: 0 }, message: null })
    );
    const response = await forwardAccountData(fetch, "GET", request("GET"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: null, revision: 0 });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(fetch).toHaveBeenCalledWith("https://api.test/me/data", {
      method: "GET",
      headers: { authorization: AUTH, accept: "application/json" },
      body: undefined
    });
  });

  it("forwards a write's body and passes a conflict through", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ status: "fail", data: { data: {}, revision: 7 } }, { status: 409 })
    );
    const response = await forwardAccountData(
      fetch,
      "PUT",
      request("PUT", { body: '{"revision":6}' })
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ data: {}, revision: 7 });
    expect(fetch).toHaveBeenCalledWith("https://api.test/me/data", {
      method: "PUT",
      headers: {
        authorization: AUTH,
        accept: "application/json",
        "content-type": "application/json"
      },
      body: '{"revision":6}'
    });
  });

  it("forwards a deletion", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const response = await forwardAccountData(fetch, "DELETE", request("DELETE"));
    expect(response.status).toBe(204);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(fetch).toHaveBeenCalledWith(
      "https://api.test/me/data",
      expect.objectContaining({ method: "DELETE", body: undefined })
    );
  });

  it("refuses what it cannot forward without asking sekai-api", async () => {
    const fetch = vi.fn();
    expect((await forwardAccountData(fetch, "GET", request("GET", { auth: "" }))).status).toBe(401);
    expect(
      (await forwardAccountData(fetch, "GET", request("GET", { auth: "Basic x" }))).status
    ).toBe(401);
    expect(
      (await forwardAccountData(fetch, "PUT", request("PUT", { type: "text/plain" }))).status
    ).toBe(415);
    const big = "x".repeat(MAX_ACCOUNT_BODY_BYTES + 1);
    expect((await forwardAccountData(fetch, "PUT", request("PUT", { body: big }))).status).toBe(
      413
    );
    env.SEKAI_API_BASE_URL = "";
    expect((await forwardAccountData(fetch, "GET", request("GET"))).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("passes the visitor's errors on and turns sekai-api's own into 502", async () => {
    for (const [upstream, answered] of [
      [400, 400],
      [401, 401],
      [413, 413],
      [503, 503],
      [500, 502],
      [404, 502]
    ] as const) {
      const fetch = vi.fn(async () => new Response(null, { status: upstream }));
      expect((await forwardAccountData(fetch, "GET", request("GET"))).status).toBe(answered);
    }
  });

  it("answers 502 when sekai-api cannot be reached or answers garbage", async () => {
    const offline = vi.fn(async () => {
      throw new Error("offline");
    });
    expect((await forwardAccountData(offline, "GET", request("GET"))).status).toBe(502);
    const garbage = vi.fn(async () => new Response("<html>", { status: 200 }));
    expect((await forwardAccountData(garbage, "GET", request("GET"))).status).toBe(502);
  });
});
