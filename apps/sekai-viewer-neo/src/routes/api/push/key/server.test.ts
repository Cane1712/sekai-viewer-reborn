import { describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => ({ pushKey: vi.fn() }));
vi.mock("#lib/server/push.js", () => push);

import { GET } from "./+server.js";

const call = () => GET({ fetch: vi.fn() } as unknown as Parameters<typeof GET>[0]);

describe("GET /api/push/key", () => {
  it("answers the key, never cached", async () => {
    push.pushKey.mockResolvedValue({ status: 200, body: { publicKey: "BAEC" } });
    const response = await call();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ publicKey: "BAEC" });
  });

  it("passes a failure on", async () => {
    push.pushKey.mockResolvedValue({ status: 503 });
    const response = await call();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
