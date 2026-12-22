import { describe, expect, it } from "vitest";
import {
  allMyVotesOf,
  pollText,
  pollsOf,
  recounted,
  sameVotes,
  totalOf,
  withVotes,
  type Poll
} from "./polls.js";

const poll: Poll = {
  id: "p1",
  title: { en: "What next?", ja: "次は?" },
  opensAt: "2026-12-20T00:00:00.000Z",
  closesAt: "2026-12-30T00:00:00.000Z",
  options: [
    { id: "a", text: { en: "A" }, votes: 3 },
    { id: "b", text: { en: "B" }, votes: 0 }
  ]
};

describe("polls", () => {
  it("are read as sekai-api answers them, leaving out what is not one", () => {
    expect(pollsOf({ polls: [poll] })).toEqual([poll]);
    expect(
      pollsOf({
        polls: [
          { ...poll, title: { ja: "x" } },
          { ...poll, closesAt: "soon" },
          null,
          { ...poll, options: [{ id: "a" }, ...poll.options] }
        ]
      })
    ).toEqual([poll]);
    expect(pollsOf({})).toBeNull();
    expect(pollsOf(null)).toBeNull();
  });

  it("show their text in the page's language, else in English", () => {
    expect(pollText(poll.title, "ja-JP")).toBe("次は?");
    expect(pollText(poll.title, "ko-KR")).toBe("What next?");
    expect(pollText(poll.title, "xx")).toBe("What next?");
  });
});

describe("votes", () => {
  it("are read by poll", () => {
    const mine = { id: "p1", allowance: 3, votes: { a: 2, b: 0 } };
    expect(allMyVotesOf({ polls: [mine, { id: "p2" }] })).toEqual(
      new Map([["p1", { id: "p1", allowance: 3, votes: { a: 2 } }]])
    );
    expect(allMyVotesOf(null)).toBeNull();
  });

  it("are given, taken back and compared", () => {
    expect(withVotes({ a: 1 }, "b", 2)).toEqual({ a: 1, b: 2 });
    expect(withVotes({ a: 1 }, "a", 0)).toEqual({});
    expect(totalOf({ a: 1, b: 2 })).toBe(3);
    expect(sameVotes({ a: 1 }, { a: 1, b: 0 })).toBe(true);
    expect(sameVotes({ a: 1 }, { b: 1 })).toBe(false);
  });

  it("move the counts", () => {
    const counts = recounted(poll, { a: 2 }, { a: 1, b: 1 }).options.map(({ votes }) => votes);
    expect(counts).toEqual([2, 1]);
    // The counts at hand may not have held the votes before.
    expect(recounted(poll, { b: 1 }, {}).options[1]?.votes).toBe(0);
  });
});
