import { afterEach, describe, expect, it, vi } from "vitest";
import { resetRequest } from "#lib/test/app-server.js";

vi.mock("$app/env/private", () => ({
  SEKAI_MASTER_API_BASE_URL: "https://master.test/api/v1"
}));

const loadCardOwnInfo = vi.hoisted(() => vi.fn());
vi.mock("#lib/server/loaders/cards.js", () => ({ loadCardOwnInfo }));

import { GET } from "./+server.js";

afterEach(() => {
  resetRequest();
  loadCardOwnInfo.mockReset();
});

const call = (params: Record<string, string>) => {
  const headers: Record<string, string> = {};
  const response = GET({
    params,
    fetch: vi.fn(),
    setHeaders: (values: Record<string, string>) => Object.assign(headers, values)
  } as unknown as Parameters<typeof GET>[0]);
  return { response, headers };
};

describe("GET /api/card/[region]/[id]/own", () => {
  it("answers the card's owned-sheet data, cached five minutes", async () => {
    const info = {
      card: { id: 12 },
      range: { top: 60, trainable: true, skillTop: 4, stories: 2 },
      stories: []
    };
    loadCardOwnInfo.mockResolvedValue(info);
    const { response, headers } = call({ region: "jp", id: "12" });
    const answer = await response;
    expect(loadCardOwnInfo).toHaveBeenCalledWith(expect.anything(), "jp", 12);
    expect(await answer.json()).toEqual(info);
    expect(headers).toEqual({ "cache-control": "public, max-age=300" });
  });

  it("answers 404 for an unknown region without loading", async () => {
    await expect(call({ region: "xx", id: "12" }).response).rejects.toMatchObject({
      status: 404
    });
    expect(loadCardOwnInfo).not.toHaveBeenCalled();
  });
});
