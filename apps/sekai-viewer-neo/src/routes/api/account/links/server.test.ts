import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ forwardSupporter: vi.fn() }));
vi.mock("#lib/server/supporter.js", () => server);

import * as entitlements from "../entitlements/+server.js";
import * as links from "./+server.js";
import * as one from "./[provider]/+server.js";
import * as start from "./[provider]/start/+server.js";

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
    ["links/afdian/start", start.POST, "afdian"]
  ] as const)("forward to /me/%s", async (path, handler, provider) => {
    expect((await call(handler as Handler, provider)).status).toBe(204);
    expect(server.forwardSupporter).toHaveBeenCalledWith(fetch, request, path);
  });

  it("know no other site", async () => {
    for (const handler of [one.POST, one.DELETE, start.POST]) {
      expect((await call(handler as Handler, "../data")).status).toBe(404);
    }
    expect(server.forwardSupporter).not.toHaveBeenCalled();
  });
});
