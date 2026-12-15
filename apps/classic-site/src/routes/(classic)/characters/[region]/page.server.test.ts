import { beforeEach, describe, expect, it, vi } from "vitest";

const { rebornLoad } = vi.hoisted(() => ({ rebornLoad: vi.fn() }));
vi.mock("#content/routes/characters/[region]/+page.server.js", () => ({ load: rebornLoad }));

import { load } from "./+page.server";

type Loaded = Exclude<Awaited<ReturnType<typeof load>>, void>;
const run = async () =>
  (await load({
    params: { region: "jp" },
    route: { id: "/(classic)/characters/[region]" }
  } as unknown as Parameters<typeof load>[0])) as Loaded;

const character = (id: string, name: string, unit: string | null) => ({
  id,
  name,
  unit,
  firstName: null,
  givenName: null,
  romanizedName: null,
  height: null,
  seq: null,
  unitRecord: null
});

describe("character list load", () => {
  beforeEach(() => {
    rebornLoad.mockReset();
  });

  it("groups Reborn's characters by unit in the game's order, other characters last", async () => {
    rebornLoad.mockResolvedValue({
      region: "jp",
      catalogue: Promise.resolve({
        items: [
          character("1", "星乃 一歌", "light_sound"),
          character("99", "Guest", null),
          character("5", "花里 みのり", "idol"),
          character("2", "天馬 咲希", "light_sound")
        ],
        unitProfiles: { light_sound: "Leo/need", idol: "MORE MORE JUMP!" },
        loadFailed: false
      })
    });

    const data = await run();

    expect(rebornLoad.mock.calls[0]![0].route.id).toBe("/characters/[region]");
    expect(data.catalogue).toEqual({
      groups: [
        {
          key: "light_sound",
          unit: "light_sound",
          unitName: "Leo/need",
          characters: [
            { id: 1, name: "星乃 一歌" },
            { id: 2, name: "天馬 咲希" }
          ]
        },
        {
          key: "idol",
          unit: "idol",
          unitName: "MORE MORE JUMP!",
          characters: [{ id: 5, name: "花里 みのり" }]
        },
        {
          key: "__unassigned",
          unit: null,
          unitName: null,
          characters: [{ id: 99, name: "Guest" }]
        }
      ],
      loadFailed: false
    });
  });

  it("passes a failed load on", async () => {
    rebornLoad.mockResolvedValue({
      region: "jp",
      catalogue: Promise.resolve({ items: [], unitProfiles: {}, loadFailed: true })
    });

    expect((await run()).catalogue).toEqual({ groups: [], loadFailed: true });
  });
});
