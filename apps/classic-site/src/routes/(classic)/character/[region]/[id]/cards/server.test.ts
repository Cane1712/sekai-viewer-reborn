import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ fetchCharacterGalleryCards: vi.fn() }));

vi.mock("#classic/server/character-game-data.js", () => mocks);
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master.test"
}));

import { GET } from "./+server";

const request = (search: string) =>
  ({
    params: { region: "jp", id: "21" },
    url: new URL(`https://content.test/classic/character/jp/21/cards${search}`)
  }) as never;

describe("classic character cards route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.fetchCharacterGalleryCards.mockResolvedValue([]);
  });

  it("reads the spoiler setting the page sends", async () => {
    await GET(request("?spoiler=true"));
    await GET(request(""));
    await GET(request("?spoiler=1"));
    expect(mocks.fetchCharacterGalleryCards.mock.calls.map((call) => call[3])).toEqual([
      true,
      false,
      false
    ]);
  });
});
