import { describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({ forwardAccountData: vi.fn() }));
vi.mock("#lib/server/account.js", () => account);

import { DELETE, GET, PUT } from "./+server.js";

type Event = Parameters<typeof GET>[0];

describe("/api/account/data", () => {
  it.each([
    ["GET", GET],
    ["PUT", PUT],
    ["DELETE", DELETE]
  ] as const)("%s forwards the request", async (method, handler) => {
    const answer = new Response(null, { status: 204 });
    account.forwardAccountData.mockResolvedValue(answer);
    const request = new Request("https://neo.test/api/account/data", { method });
    const fetch = vi.fn();
    expect(await handler({ fetch, request } as unknown as Event)).toBe(answer);
    expect(account.forwardAccountData).toHaveBeenLastCalledWith(fetch, method, request);
  });
});
