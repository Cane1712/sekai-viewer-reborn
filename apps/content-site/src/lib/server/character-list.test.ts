import { describe, expect, it } from "vitest";
import { parseCharacterList } from "./character-list";

const ids = (items: object[]): string[] =>
  parseCharacterList({ items }, []).map((character) => String(character.id));

describe("parseCharacterList", () => {
  it("orders characters by seq", () => {
    expect(
      ids([
        { id: 2, seq: 1, firstName: "A" },
        { id: 1, seq: 2, firstName: "B" }
      ])
    ).toEqual(["2", "1"]);
  });

  it("orders characters without seq numerically by ID", () => {
    expect(
      ids([
        { id: 1, firstName: "A" },
        { id: 10, firstName: "B" },
        { id: 2, firstName: "C" }
      ])
    ).toEqual(["1", "2", "10"]);
  });

  it("joins the English name parts into a romanised name", () => {
    const [miku, unnamed] = parseCharacterList(
      {
        items: [
          {
            id: 21,
            firstName: "初音",
            givenName: "ミク",
            firstNameEnglish: "HATSUNE",
            givenNameEnglish: "MIKU"
          },
          { id: 22, firstName: "鏡音", givenName: "リン" }
        ]
      },
      []
    );

    expect(miku?.romanizedName).toBe("HATSUNE MIKU");
    expect(unnamed?.romanizedName).toBeNull();
  });

  it("drops a romanised name that lacks one of two native name parts", () => {
    const [partial, single] = parseCharacterList(
      {
        items: [
          { id: 1, firstName: "星乃", givenName: "一歌", firstNameEnglish: "HOSHINO" },
          { id: 25, givenName: "MEIKO", givenNameEnglish: "MEIKO" }
        ]
      },
      []
    );

    expect(partial?.romanizedName).toBeNull();
    expect(single?.romanizedName).toBe("MEIKO");
  });
});
