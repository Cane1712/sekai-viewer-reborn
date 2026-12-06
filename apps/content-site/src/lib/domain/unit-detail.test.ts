import { describe, expect, it } from "vitest";
import { formatUnitMemberName, splitUnitMembers } from "./unit-detail";

describe("formatUnitMemberName", () => {
  it("prefers the localized given name parts", () => {
    expect(
      formatUnitMemberName({
        gameCharacterId: 1,
        firstName: "星乃",
        givenName: "一歌",
        firstNameEnglish: "HOSHINO",
        givenNameEnglish: "ICHICA"
      })
    ).toBe("星乃 一歌");
  });

  it("falls back to the English name parts", () => {
    expect(
      formatUnitMemberName({
        gameCharacterId: 2,
        firstName: null,
        givenName: null,
        firstNameEnglish: "HANASATO",
        givenNameEnglish: "MINORI"
      })
    ).toBe("HANASATO MINORI");
  });

  it("falls back to the character id when no name is available", () => {
    expect(
      formatUnitMemberName({
        gameCharacterId: 21,
        firstName: null,
        givenName: null,
        firstNameEnglish: null,
        givenNameEnglish: null
      })
    ).toBe("#21");
  });
});

describe("splitUnitMembers", () => {
  const roster = [1, 2, 21, 26, 27].map((gameCharacterId) => ({ gameCharacterId }));

  it("puts the Virtual Singers of another unit in the support list", () => {
    expect(splitUnitMembers("light_sound", roster)).toEqual({
      main: [{ gameCharacterId: 1 }, { gameCharacterId: 2 }, { gameCharacterId: 27 }],
      support: [{ gameCharacterId: 21 }, { gameCharacterId: 26 }]
    });
  });

  it("keeps every Virtual Singer unit member as a main member", () => {
    expect(splitUnitMembers("piapro", roster)).toEqual({ main: roster, support: [] });
  });

  it("returns empty lists for an empty roster", () => {
    expect(splitUnitMembers("idol", [])).toEqual({ main: [], support: [] });
  });
});
