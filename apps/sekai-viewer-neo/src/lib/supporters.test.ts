import { describe, expect, it } from "vitest";
import { supporterListOf, topSupporters } from "./supporters.js";

const id = "0123456789abcdef0123456789abcdef";
const member = (more: object = {}) => ({
  name: "Miku",
  level: 4,
  sites: ["kofi", "patreon"],
  avatar: `/supporters/avatars/${id}`,
  ...more
});

describe("supporterListOf", () => {
  it("reads people with their sites and a picture of this site", () => {
    expect(
      supporterListOf({ members: [member()], tips: [{ name: " Rin ", sites: ["afdian"] }] })
    ).toEqual({
      members: [
        {
          name: "Miku",
          level: 4,
          sites: ["Ko-fi", "Patreon"],
          avatar: `/api/supporters/avatars/${id}`
        }
      ],
      tips: [{ name: "Rin", sites: ["afdian"] }]
    });
  });

  it("leaves out what it does not know", () => {
    const list = supporterListOf({
      members: [
        member({ sites: ["other"], avatar: "https://evil.test/a.png" }),
        member({ avatar: "/supporters/avatars/../../me" }),
        member({ level: 9 }),
        member({ name: " " }),
        null
      ],
      tips: [{}]
    });
    expect(list?.members.map(({ sites, avatar }) => [sites.length, avatar])).toEqual([
      [0, null],
      [2, null]
    ]);
    expect(list?.tips).toEqual([]);
  });

  it("is null for anything but a list", () => {
    expect(supporterListOf(null)).toBeNull();
    expect(supporterListOf({ members: [] })).toBeNull();
  });
});

describe("topSupporters", () => {
  it("takes the highest level alone, of every site", () => {
    const list = supporterListOf({
      members: [member(), member({ name: "Len", sites: ["afdian"] }), member({ level: 3 })],
      tips: []
    });
    expect(topSupporters(list).map(({ name }) => name)).toEqual(["Miku", "Len"]);
    expect(topSupporters(null)).toEqual([]);
  });
});
