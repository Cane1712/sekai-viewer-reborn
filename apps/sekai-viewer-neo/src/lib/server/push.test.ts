import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  SEKAI_API_BASE_URL: "https://api.test/api/" as string | undefined,
  PUSH_API_KEY: "push-secret" as string | undefined
}));
vi.mock("$app/env/private", () => env);

import { forwardSubscription, pushKey } from "./push.js";

const request = (body: string, contentType = "application/json") =>
  new Request("https://neo.test/api/push/subscription", {
    method: "PUT",
    headers: { "content-type": contentType },
    body
  });

beforeEach(() => {
  env.SEKAI_API_BASE_URL = "https://api.test/api/";
  env.PUSH_API_KEY = "push-secret";
});

describe("pushKey", () => {
  it("reads the key out of sekai-api's envelope", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ status: "success", data: { publicKey: "BAEC" } })
    );
    await expect(pushKey(fetch)).resolves.toEqual({ status: 200, body: { publicKey: "BAEC" } });
    expect(fetch).toHaveBeenCalledWith("https://api.test/push/key", expect.anything());
  });

  it("is unavailable without sekai-api or the push key", async () => {
    const fetch = vi.fn();
    env.PUSH_API_KEY = " ";
    await expect(pushKey(fetch)).resolves.toEqual({ status: 503 });
    env.PUSH_API_KEY = "push-secret";
    env.SEKAI_API_BASE_URL = undefined;
    await expect(pushKey(fetch)).resolves.toEqual({ status: 503 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["an error", async () => new Response(null, { status: 503 })],
    ["no key", async () => Response.json({ publicKey: "" })],
    ["no JSON", async () => new Response("oops")],
    [
      "a network failure",
      async () => {
        throw new Error("down");
      }
    ]
  ])("answers 502 for %s", async (_label, answer) => {
    await expect(pushKey(vi.fn(answer))).resolves.toEqual({ status: 502 });
  });
});

describe("forwardSubscription", () => {
  it("passes the body on with the push key", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    await expect(forwardSubscription(fetch, "PUT", request('{"a":1}'))).resolves.toEqual({
      status: 204
    });
    expect(fetch).toHaveBeenCalledWith("https://api.test/push/subscriptions", {
      method: "PUT",
      headers: { "content-type": "application/json", "x-push-key": "push-secret" },
      body: '{"a":1}'
    });
  });

  it("is unavailable without the push key", async () => {
    env.PUSH_API_KEY = undefined;
    await expect(forwardSubscription(vi.fn(), "DELETE", request("{}"))).resolves.toEqual({
      status: 503
    });
  });

  it("refuses what isn't JSON or is too large", async () => {
    const fetch = vi.fn();
    await expect(forwardSubscription(fetch, "PUT", request("{}", "text/plain"))).resolves.toEqual({
      status: 415
    });
    await expect(
      forwardSubscription(fetch, "PUT", request(`"${"x".repeat(17 * 1024)}"`))
    ).resolves.toEqual({ status: 413 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [400, 400],
    [404, 404],
    [401, 502],
    [500, 502]
  ])("answers sekai-api's %i as %i", async (upstream, status) => {
    const fetch = vi.fn(async () => new Response(null, { status: upstream }));
    await expect(forwardSubscription(fetch, "PUT", request("{}"))).resolves.toEqual({ status });
  });

  it("answers 502 when sekai-api can't be reached", async () => {
    const fetch = vi.fn(async () => {
      throw new Error("down");
    });
    await expect(forwardSubscription(fetch, "DELETE", request("{}"))).resolves.toEqual({
      status: 502
    });
  });
});
