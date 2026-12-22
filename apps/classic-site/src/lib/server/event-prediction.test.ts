import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("#classic/server/asset-listing-base.js", () => ({
  getServerAssetBaseUrl: () => "https://internal-assets.test"
}));

import {
  FAILURE_RETRY_MS,
  PREDICTION_FRESH_MS,
  PREDICTION_MAX_AGE_MS,
  clearEventPredictionCache,
  getEventPrediction,
  parseEventPrediction
} from "./event-prediction.js";

const upstream = (eventId = 201, ts = 1776169263346) => ({
  status: "success",
  message: "",
  data: { "50": 69235002, "100": 47037173, "1000": 10310954, "100000": 978974, ts },
  rank: { "50": 46657545, ts },
  event: { id: eventId, name: "Event", startAt: 1775714400000, aggregateAt: 1776340799000 }
});

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });

afterEach(() => clearEventPredictionCache());

describe("parseEventPrediction", () => {
  it("reads the event id, the calculation time and the predicted scores", () => {
    expect(parseEventPrediction(upstream())).toEqual({
      eventId: 201,
      predictedAt: 1776169263346,
      scores: { 50: 69235002, 100: 47037173, 1000: 10310954, 100000: 978974 }
    });
  });

  it("rejects failed or malformed files", () => {
    expect(parseEventPrediction({ ...upstream(), status: "error" })).toBeNull();
    expect(parseEventPrediction({ status: "success", data: {}, event: { id: 1 } })).toBeNull();
    expect(parseEventPrediction(null)).toBeNull();
    expect(parseEventPrediction({ ...upstream(), event: { id: "x" } })).toBeNull();
  });
});

describe("getEventPrediction", () => {
  it("reads only for JP and never rejects", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await getEventPrediction("en", fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(await getEventPrediction("jp", fetcher)).toBeNull();
    expect(fetcher).toHaveBeenCalledWith(
      "https://internal-assets.test/sekai-best-assets/sekai-event-predict.json",
      expect.anything()
    );
  });

  it("serves a fresh value from memory and a stale one while refreshing", async () => {
    let clock = 1_000_000;
    const now = () => clock;
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(upstream(201)))
      .mockResolvedValueOnce(jsonResponse(upstream(202)));

    expect((await getEventPrediction("jp", fetcher, now))?.eventId).toBe(201);
    clock += PREDICTION_FRESH_MS - 1;
    expect((await getEventPrediction("jp", fetcher, now))?.eventId).toBe(201);
    expect(fetcher).toHaveBeenCalledTimes(1);

    clock += 2;
    // Stale: the old value comes back at once and a refresh starts.
    expect((await getEventPrediction("jp", fetcher, now))?.eventId).toBe(201);
    expect(fetcher).toHaveBeenCalledTimes(2);
    await vi.waitFor(async () =>
      expect((await getEventPrediction("jp", fetcher, now))?.eventId).toBe(202)
    );
  });

  it("keeps the last good value through a failed refresh until it is too old", async () => {
    let clock = 0;
    const now = () => clock;
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(upstream(201)))
      .mockResolvedValue(jsonResponse({}, 503));

    expect((await getEventPrediction("jp", fetcher, now))?.eventId).toBe(201);
    clock += PREDICTION_FRESH_MS;
    expect((await getEventPrediction("jp", fetcher, now))?.eventId).toBe(201);
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    await Promise.resolve();
    expect((await getEventPrediction("jp", fetcher, now))?.eventId).toBe(201);

    clock = PREDICTION_MAX_AGE_MS + 1;
    expect(await getEventPrediction("jp", fetcher, now)).toBeNull();
  });

  it("tries a failed first read again after the short retry interval", async () => {
    let clock = 0;
    const now = () => clock;
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValue(jsonResponse(upstream(201)));

    expect(await getEventPrediction("jp", fetcher, now)).toBeNull();
    clock = FAILURE_RETRY_MS - 1;
    expect(await getEventPrediction("jp", fetcher, now)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);

    clock = FAILURE_RETRY_MS;
    await getEventPrediction("jp", fetcher, now);
    expect(fetcher).toHaveBeenCalledTimes(2);
    await vi.waitFor(async () =>
      expect((await getEventPrediction("jp", fetcher, now))?.eventId).toBe(201)
    );
  });
});
