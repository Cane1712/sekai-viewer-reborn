import { describe, expect, it } from "vitest";
import type { MeCard } from "../me/me-data.js";
import { oshiProgress } from "./oshi-progress.js";

const card = (id: number, rarity: string, releaseAt: number, characterId = 5): MeCard => ({
  id,
  prefix: `#${id}`,
  assetBundleName: null,
  attr: "cute",
  rarity,
  characterId,
  releaseAt,
  skillKind: null
});

describe("oshiProgress", () => {
  it("counts released cards, the 4★ missing newest first and the stories not read", () => {
    const cards = [
      card(1, "rarity_4", 10),
      card(2, "rarity_4", 20),
      card(3, "rarity_3", 30),
      card(4, "rarity_4", 999),
      card(5, "rarity_4", 10, 6)
    ];
    const progress = oshiProgress(
      cards,
      5,
      [3],
      { "card/3/1": { line: 9, total: 9, read: true, at: 1 } },
      100
    );
    expect(progress).toMatchObject({ released: 3, owned: 1, four: 2, fourOwned: 0, unread: 5 });
    expect(progress.missingFour.map((item) => item.id)).toEqual([2, 1]);
  });
});
