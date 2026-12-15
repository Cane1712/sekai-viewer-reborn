import { describe, expect, it, vi } from "vitest";
import type { EventMetadataResponse } from "#tools/lib/server/event-catalog.js";
import { getRegionCurrentEvents, toRegionCurrentEvent } from "./region-current-events";

const metadata = {
  id: 201,
  name: "An event",
  startAt: "2026-01-01T00:00:00.000Z",
  aggregateAt: "2026-01-09T12:00:00.000Z",
  closedAt: null,
  eventType: "marathon",
  assetBundleName: "event_x"
};

describe("toRegionCurrentEvent", () => {
  it("maps an available event onto the home page's row", () => {
    expect(toRegionCurrentEvent("jp", { status: "available", metadata })).toEqual({
      region: "jp",
      status: "available",
      event: {
        id: "201",
        name: "An event",
        eventType: "marathon",
        unit: null,
        startAt: metadata.startAt,
        aggregateAt: metadata.aggregateAt,
        closedAt: null,
        assetBundleName: "event_x"
      }
    });
  });

  it("reports a network failure as failed and anything else as no event", () => {
    expect(toRegionCurrentEvent("en", { status: "network-error", metadata: null }).status).toBe(
      "failed"
    );
    expect(toRegionCurrentEvent("en", { status: "sdk-error", metadata: null }).status).toBe(
      "unavailable"
    );
  });
});

describe("getRegionCurrentEvents", () => {
  it("returns one row per tracker region and never rejects", async () => {
    const load = vi.fn(async (_base: string, region: string): Promise<EventMetadataResponse> => {
      if (region === "kr") throw new Error("down");
      return { status: "available", metadata };
    });
    const rows = await getRegionCurrentEvents("https://api.example", load);
    expect(rows.map((row) => row.region)).toEqual(["jp", "tw", "en", "kr"]);
    expect(rows.find((row) => row.region === "kr")?.status).toBe("failed");
  });
});
