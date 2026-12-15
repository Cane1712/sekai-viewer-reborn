import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchCharacterCostumeParts: vi.fn(),
  fetchCharacterCostumeGroup: vi.fn()
}));

vi.mock("#classic/server/character-game-data.js", () => mocks);
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master.test"
}));

import { GET } from "./+server";

const request = (search: string) =>
  ({
    params: { region: "jp", id: "21" },
    url: new URL(`https://content.test/classic/character/jp/21/costumes${search}`)
  }) as never;

describe("classic character costumes route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.fetchCharacterCostumeParts.mockResolvedValue({});
    mocks.fetchCharacterCostumeGroup.mockResolvedValue([]);
  });

  it("passes the spoiler setting to the parts and to one part's colors", async () => {
    await GET(request("?spoiler=true"));
    await GET(request(""));
    expect(mocks.fetchCharacterCostumeParts.mock.calls.map((call) => call[3])).toEqual([
      true,
      false
    ]);
    await GET(request("?group=7&part=body&spoiler=true"));
    expect(mocks.fetchCharacterCostumeGroup).toHaveBeenCalledWith(
      "https://master.test",
      "jp",
      21,
      7,
      "body",
      true
    );
  });
});
