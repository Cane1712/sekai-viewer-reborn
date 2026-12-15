import { describe, expect, it } from "vitest";
import { groupLive2dModels } from "./l2d-browse-groups.js";

type Model = { id: string; characterId?: number | null; characterType?: string | null };

describe("groupLive2dModels", () => {
  it("groups models by character in the order of the characters", () => {
    const models: Model[] = [
      { id: "b1", characterId: 2, characterType: "game_character" },
      { id: "a1", characterId: 1, characterType: "game_character" },
      { id: "b2", characterId: 2, characterType: "game_character" }
    ];
    const result = groupLive2dModels(models, [
      { id: 1, characterType: "game_character", name: " Ichika " },
      { id: 2, characterType: "game_character", name: "Saki" }
    ]);
    expect(result).toEqual([
      {
        key: "game_character",
        groups: [
          {
            id: "character-1",
            characterId: "1",
            characterType: "game_character",
            name: "Ichika",
            models: [models[1]]
          },
          {
            id: "character-2",
            characterId: "2",
            characterType: "game_character",
            name: "Saki",
            models: [models[0], models[2]]
          }
        ]
      }
    ]);
  });

  it("leaves out characters without models and tabs without groups", () => {
    const result = groupLive2dModels(
      [{ id: "m", characterId: 1, characterType: "mob" }],
      [
        { id: 1, characterType: "mob", name: "Passer-by" },
        { id: 5, characterType: "game_character", name: "Unused" }
      ]
    );
    expect(result.map((tab) => tab.key)).toEqual(["mob"]);
    expect(result[0].groups.map((group) => group.id)).toEqual(["character-mob-1"]);
  });

  it("splits groups into game, sub and mob tabs in that order", () => {
    const result = groupLive2dModels(
      [
        { id: "mob", characterId: 3, characterType: "mob" },
        { id: "sub", characterId: 2, characterType: "sub_game_character" },
        { id: "game", characterId: 1, characterType: "game_character" }
      ],
      []
    );
    expect(result.map((tab) => tab.key)).toEqual(["game_character", "sub_game_character", "mob"]);
  });

  it("adds a group, without a name, for a character not in the list", () => {
    const [tab] = groupLive2dModels([{ id: "x", characterId: 7, characterType: null }], []);
    expect(tab.groups).toEqual([
      {
        id: "character-7",
        characterId: "7",
        characterType: null,
        name: null,
        models: [{ id: "x", characterId: 7, characterType: null }]
      }
    ]);
  });

  it("puts a model without a character in the uncategorized group of the game tab", () => {
    const [tab] = groupLive2dModels([{ id: "x" }], []);
    expect(tab.key).toBe("game_character");
    expect(tab.groups[0]).toMatchObject({ id: "character-uncategorized", characterId: null });
  });

  it("lists a model with an unknown character type in no tab", () => {
    expect(groupLive2dModels([{ id: "x", characterId: 1, characterType: "npc" }], [])).toEqual([]);
  });

  it("skips characters without an id and treats a blank name as missing", () => {
    const result = groupLive2dModels(
      [{ id: "x", characterId: 4 }],
      [
        { id: null, name: "Nobody" },
        { id: "4", name: "   " }
      ]
    );
    expect(result[0].groups).toHaveLength(1);
    expect(result[0].groups[0]).toMatchObject({
      id: "character-4",
      name: null,
      characterType: null
    });
  });
});
