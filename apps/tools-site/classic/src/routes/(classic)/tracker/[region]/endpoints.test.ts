import { describe, expect, it, vi } from "vitest";

vi.mock("$app/env/private", () => ({
  SEKAI_API_BASE_URL: "https://api.test",
  SEKAI_MASTER_API_BASE_URL: "https://master.test"
}));
vi.mock("#lib/server/tracker-time-travel.js", () => ({
  getTrackerSnapshotAt: vi.fn(async () => ({ status: "available", rankings: [] }))
}));

import { GET as classicHealthz } from "../../healthz/+server";
import { GET as classicSnapshot } from "./snapshot/+server";
import { GET as rebornHealthz } from "#reborn-routes/healthz/+server.js";
import { GET as rebornSnapshot } from "#reborn-routes/tracker/[region]/snapshot/+server.js";

const eventFor = (routeId: string, path: string, params: Record<string, string> = {}) =>
  ({
    url: new URL(path, "https://tools.example"),
    params,
    route: { id: routeId },
    request: new Request(new URL(path, "https://tools.example"))
  }) as never;

const cacheHeaders = (response: Response) => ({
  cacheControl: response.headers.get("cache-control"),
  vary: response.headers.get("vary")
});

describe("classic endpoints that run Reborn's handler", () => {
  it("answer with the headers Reborn's handler gives its own route", async () => {
    const snapshotPath = "/tracker/jp/snapshot?eventId=150&timestamp=2026-01-01T12:00:00.000Z";
    const classic = await classicSnapshot(
      eventFor("/(classic)/tracker/[region]/snapshot", snapshotPath, { region: "jp" })
    );
    const reborn = await rebornSnapshot(
      eventFor("/tracker/[region]/snapshot", snapshotPath, { region: "jp" })
    );
    expect(await classic.json()).toEqual(await reborn.json());
    expect(cacheHeaders(classic)).toEqual(cacheHeaders(reborn));

    const classicHealth = await classicHealthz(eventFor("/(classic)/healthz", "/healthz"));
    const rebornHealth = await rebornHealthz();
    expect(cacheHeaders(classicHealth)).toEqual(cacheHeaders(rebornHealth));
    expect(classicHealth.headers.get("cache-control")).toBe("no-store");
  });
});
