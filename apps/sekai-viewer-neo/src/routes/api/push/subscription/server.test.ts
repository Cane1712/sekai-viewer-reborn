import { describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => ({ forwardSubscription: vi.fn() }));
vi.mock("#lib/server/push.js", () => push);

import { DELETE, PUT } from "./+server.js";

type Event = Parameters<typeof PUT>[0];

describe("/api/push/subscription", () => {
  it.each([
    ["PUT", PUT],
    ["DELETE", DELETE]
  ] as const)("%s forwards the request and answers its status", async (method, handler) => {
    push.forwardSubscription.mockResolvedValue({ status: 204 });
    const request = new Request("https://neo.test/api/push/subscription", { method });
    const fetch = vi.fn();
    const response = await handler({ fetch, request } as unknown as Event);
    expect(push.forwardSubscription).toHaveBeenLastCalledWith(fetch, method, request);
    expect(response.status).toBe(204);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
