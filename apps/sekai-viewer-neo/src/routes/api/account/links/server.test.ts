import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ forwardSupporter: vi.fn() }));
vi.mock("#lib/server/supporter.js", () => server);

import * as entitlements from "../entitlements/+server.js";
import * as links from "./+server.js";
import * as one from "./[provider]/+server.js";
import * as start from "./[provider]/start/+server.js";
import * as tickets from "../tickets/+server.js";
import * as ticket from "../tickets/[id]/[action]/+server.js";
import * as redeem from "../tickets/redeem/+server.js";

type Handler = (event: never) => Response | Promise<Response>;

const fetch = vi.fn();
const request = new Request("https://neo.test/");
const call = (handler: Handler, provider?: string) =>
  handler({ fetch, request, params: { provider } } as never);

beforeEach(() => {
  server.forwardSupporter.mockReset();
  server.forwardSupporter.mockResolvedValue(new Response(null, { status: 204 }));
});

describe("/api/account supporter routes", () => {
  it.each([
    ["entitlements", entitlements.GET, undefined],
    ["links", links.GET, undefined],
    ["links/patreon", one.POST, "patreon"],
    ["links/kofi", one.DELETE, "kofi"],
    ["links/afdian/start", start.POST, "afdian"],
    ["tickets", tickets.GET, undefined],
    ["tickets/redeem", redeem.POST, undefined]
  ] as const)("forward to /me/%s", async (path, handler, provider) => {
    expect((await call(handler as Handler, provider)).status).toBe(204);
    expect(server.forwardSupporter).toHaveBeenCalledWith(fetch, request, path);
  });

  it("forward what is done with a ticket, and nothing else", async () => {
    const id = "0b9f3c1e-6d0a-4c56-9f0f-1f2e3d4c5b6a";
    const act = (params: object) => ticket.POST({ fetch, request, params } as never);
    for (const action of ["use", "code"]) {
      await act({ id, action });
      expect(server.forwardSupporter).toHaveBeenLastCalledWith(
        fetch,
        request,
        `tickets/${id}/${action}`
      );
    }
    server.forwardSupporter.mockClear();
    expect((await act({ id, action: "delete" })).status).toBe(404);
    expect((await act({ id: "../../data", action: "use" })).status).toBe(404);
    expect(server.forwardSupporter).not.toHaveBeenCalled();
  });

  it("know no other site", async () => {
    for (const handler of [one.POST, one.DELETE, start.POST]) {
      expect((await call(handler as Handler, "../data")).status).toBe(404);
    }
    expect(server.forwardSupporter).not.toHaveBeenCalled();
  });
});
