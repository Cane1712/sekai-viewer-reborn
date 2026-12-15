import { describe, expect, it, vi } from "vitest";
import * as teamBuilder from "#classic/server/team-builder.js";
import { GET as getCards } from "./cards/+server.js";
import { GET as getEvent } from "./event/+server.js";
import { GET as getIndex } from "./index/+server.js";

vi.mock("#classic/server/team-builder.js", async (importOriginal) => ({
  ...(await importOriginal<typeof teamBuilder>()),
  loadTeamBuilderCards: vi.fn(),
  loadTeamBuilderEvent: vi.fn(),
  loadTeamBuilderIndex: vi.fn()
}));

type Handler = (event: never) => Promise<Response> | Response;

const cacheControlOf = async (handler: Handler, query: string): Promise<string | undefined> => {
  const headers: Record<string, string> = {};
  await handler({
    url: new URL(`http://localhost/event_calc/team-builder/x?${query}`),
    setHeaders: (values: Record<string, string>) => Object.assign(headers, values)
  } as never);
  return headers["cache-control"];
};

const empty = { characters: [], skills: [], cards: [], deckBonuses: [], cardBonuses: {} };

describe("team builder endpoints", () => {
  it.each([
    ["index", getIndex, teamBuilder.loadTeamBuilderIndex, ""],
    ["cards", getCards, teamBuilder.loadTeamBuilderCards, "ids=1"],
    ["event", getEvent, teamBuilder.loadTeamBuilderEvent, "eventId=1"]
  ] as const)(
    "keeps a failed %s answer out of shared caches",
    async (_name, handler, load, query) => {
      vi.mocked(load).mockResolvedValueOnce({ status: "unavailable", eventId: 1, ...empty });
      expect(await cacheControlOf(handler as Handler, query)).toBe("private, no-store");
      vi.mocked(load).mockResolvedValueOnce({ status: "available", eventId: 1, ...empty });
      expect(await cacheControlOf(handler as Handler, query)).toBe("public, max-age=600");
    }
  );
});
