import { afterEach, describe, expect, it, vi } from "vitest";

const reborn = vi.hoisted(() => ({ load: vi.fn() }));
const getEventPrediction = vi.hoisted(() => vi.fn(async () => null));
const getRegionCurrentEvents = vi.hoisted(() => vi.fn(async () => []));

vi.mock("$app/env/private", () => ({
  SEKAI_API_BASE_URL: "https://api.test",
  SEKAI_MASTER_API_BASE_URL: "https://master.test"
}));
vi.mock("#reborn-routes/tracker/[region]/+page.server.js", async (importOriginal) => {
  const original = await importOriginal<{ load: (event: unknown) => unknown }>();
  reborn.load.mockImplementation(original.load);
  return { load: reborn.load };
});
vi.mock("#classic/server/event-prediction.js", () => ({ getEventPrediction }));
vi.mock("#classic/server/region-current-events.js", () => ({ getRegionCurrentEvents }));

import { load } from "./+page.server";

type LoadEvent = Parameters<typeof load>[0];
type LoadData = Exclude<Awaited<ReturnType<typeof load>>, void>;

const run = async (path: string): Promise<LoadData> => {
  const url = new URL(path, "https://tools.example");
  const event = {
    params: { region: url.pathname.split("/")[2] },
    url,
    route: { id: "/(classic)/tracker/[region]" },
    depends: () => {}
  } as unknown as LoadEvent;
  return (await load(event)) as LoadData;
};

const rebornData = (eventId: number | null, currentEventId: number) => ({
  region: "jp",
  selection: eventId === null ? { mode: "live", eventId } : { mode: "history", eventId },
  selectionStatus: "valid",
  catalog: Promise.resolve({ currentEvent: { id: currentEventId } })
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("classic tracker load", () => {
  it("reads nothing more for an invalid event id", async () => {
    const data = await run("/tracker/jp?eventId=abc");

    expect(data.selectionStatus).toBe("invalid-event-id");
    expect(await data.prediction).toBeNull();
    expect(data.regionEvents).toBeNull();
    expect(getEventPrediction).not.toHaveBeenCalled();
    expect(getRegionCurrentEvents).not.toHaveBeenCalled();
  });

  it("reads the prediction for the live event", async () => {
    reborn.load.mockResolvedValueOnce(rebornData(null, 150));
    const data = await run("/tracker/jp");

    await data.prediction;
    expect(getEventPrediction).toHaveBeenCalledWith("jp");
    expect(getRegionCurrentEvents).toHaveBeenCalledTimes(1);
  });

  it("reads the prediction for a chosen event only when it is the current one", async () => {
    reborn.load.mockResolvedValueOnce(rebornData(120, 150));
    expect(await (await run("/tracker/jp?eventId=120")).prediction).toBeNull();
    expect(getEventPrediction).not.toHaveBeenCalled();

    reborn.load.mockResolvedValueOnce(rebornData(150, 150));
    const current = await run("/tracker/jp?eventId=150");
    await current.prediction;
    expect(getEventPrediction).toHaveBeenCalledWith("jp");
  });
});
