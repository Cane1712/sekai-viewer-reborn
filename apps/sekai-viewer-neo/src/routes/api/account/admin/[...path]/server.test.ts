import { beforeEach, describe, expect, it, vi } from "vitest";

const forwardSupporter = vi.hoisted(() => vi.fn(async () => new Response(null)));
vi.mock("#lib/server/supporter.js", () => ({ forwardSupporter }));

import { DELETE, GET, POST, PUT } from "./+server.js";

const ID = "0b9f3c1e-6d0a-4c56-9f0f-1f2e3d4c5b6a";
const handlers = { GET, POST, PUT, DELETE };
const ask = async (method: keyof typeof handlers, path: string): Promise<number> => {
  const request = new Request(`https://neo.test/api/account/admin/${path}`, { method });
  return (await handlers[method]({ fetch, request, params: { path } } as never)).status;
};

beforeEach(() => void forwardSupporter.mockClear());

describe("/api/account/admin", () => {
  it("forwards the requests the admin page makes", async () => {
    await ask("GET", "tickets/undelivered");
    await ask("GET", "actions");
    await ask("GET", "polls");
    await ask("GET", "supporters");
    await ask("POST", "supporters/hidden");
    await ask("PUT", `polls/${ID}`);
    await ask("DELETE", `polls/${ID}`);
    for (const path of ["support/find", "tickets", "members/end", "polls", `tickets/${ID}/code`]) {
      await ask("POST", path);
    }
    expect(forwardSupporter).toHaveBeenCalledTimes(12);
    expect(forwardSupporter).toHaveBeenLastCalledWith(
      fetch,
      expect.any(Request),
      `tickets/${ID}/code`,
      "admin"
    );
  });

  it("forwards nothing else", async () => {
    for (const path of ["", "tickets/undelivered/x", "../me/data", `tickets/${ID}`, "tickets"]) {
      expect(await ask("GET", path)).toBe(404);
    }
    expect(await ask("POST", `tickets/${ID}/../x/code`)).toBe(404);
    expect(await ask("DELETE", `tickets/${ID}`)).toBe(404);
    expect(await ask("PUT", "polls")).toBe(404);
    expect(forwardSupporter).not.toHaveBeenCalled();
  });
});
