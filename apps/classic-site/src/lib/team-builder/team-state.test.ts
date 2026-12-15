import { describe, expect, it, vi } from "vitest";
import { TeamBuilderData } from "./client.js";
import { TeamBuilderTeam } from "./team-state.svelte.js";
import type { SavedTeam, TeamBuilderCardDetail, TeamBuilderIndexCard } from "./types.js";

/** A two-star card with parameters at its new-card level (30) only. */
const detailOf = (id: number, overrides: Partial<TeamBuilderCardDetail> = {}) => {
  const atLevel30 = (value: number) => Array.from({ length: 30 }, (_, i) => (i === 29 ? value : 0));
  return {
    id,
    characterId: 1,
    rarityType: "rarity_2",
    attr: "happy",
    assetbundleName: `res001_no${id}`,
    skillId: 2,
    supportUnit: "none",
    params: [atLevel30(1000), atLevel30(2000), atLevel30(3000)],
    trainingBonus: 0,
    episodeBonuses: [100, 200],
    scoreUp: [30, 35, 40, 50],
    ...overrides
  } satisfies TeamBuilderCardDetail;
};

const indexCard = (id: number, rarityType = "rarity_2"): TeamBuilderIndexCard => ({
  id,
  characterId: 1,
  rarityType,
  attr: "happy",
  assetbundleName: `res001_no${id}`,
  skillId: 2,
  supportUnit: "none"
});

/** Serves the card details the server holds; ids it lacks are left out of the answer. */
const serveCards = (cards: readonly TeamBuilderCardDetail[]) =>
  vi.fn(async (input: RequestInfo | URL) => {
    const ids = (new URL(String(input), "https://classic.test").searchParams.get("ids") ?? "")
      .split(",")
      .map(Number);
    return Response.json({
      status: "available",
      cards: cards.filter((card) => ids.includes(card.id))
    });
  });

const createTeam = (fetcher: ReturnType<typeof serveCards>) =>
  new TeamBuilderTeam(new TeamBuilderData("jp", fetcher as unknown as typeof fetch));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("TeamBuilderTeam", () => {
  describe("toggle", () => {
    it("adds a card with its new-card state and loads its details", async () => {
      const fetcher = serveCards([detailOf(1)]);
      const team = createTeam(fetcher);
      expect(team.toggle(indexCard(1))).toBe("added");
      expect(team.states).toEqual([
        expect.objectContaining({ cardId: 1, level: 30, skillLevel: 1, trainable: false })
      ]);
      expect(team.ready).toBe(false);
      await settle();
      expect(team.ready).toBe(true);
      expect(team.lookup(1)?.id).toBe(1);
      expect(fetcher).toHaveBeenCalledOnce();
    });

    it("adds a card with a given state", () => {
      const team = createTeam(serveCards([]));
      const state = {
        cardId: 3,
        level: 45,
        masterRank: 2,
        skillLevel: 3,
        story1Unlock: false,
        story2Unlock: true,
        trainable: true,
        trained: false
      };
      team.toggle(indexCard(3, "rarity_3"), state);
      expect(team.states).toEqual([state]);
    });

    it("takes out a card already in the team", () => {
      const team = createTeam(serveCards([]));
      team.toggle(indexCard(1));
      team.toggle(indexCard(2));
      expect(team.toggle(indexCard(1))).toBe("removed");
      expect(team.cardIds).toEqual([2]);
    });

    it("refuses a sixth card", () => {
      const team = createTeam(serveCards([]));
      for (const id of [1, 2, 3, 4, 5]) expect(team.toggle(indexCard(id))).toBe("added");
      expect(team.toggle(indexCard(6))).toBe("full");
      expect(team.size).toBe(5);
    });
  });

  describe("card details", () => {
    it("reports a card the server did not return as a load error", async () => {
      const team = createTeam(serveCards([detailOf(1)]));
      team.toggle(indexCard(1));
      team.toggle(indexCard(2));
      await settle();
      expect(team.loadError).toBe(true);
      expect(team.ready).toBe(false);
      expect(team.lookup(2)).toBeUndefined();
    });

    it("reports a failed request as a load error, and a retry clears it", async () => {
      const fetcher = serveCards([detailOf(1)]);
      fetcher.mockRejectedValueOnce(new Error("offline"));
      const team = createTeam(fetcher);
      team.toggle(indexCard(1));
      await settle();
      expect(team.loadError).toBe(true);
      await team.retry();
      expect(team.loadError).toBe(false);
      expect(team.ready).toBe(true);
    });

    it("asks only for cards it does not hold", async () => {
      const fetcher = serveCards([detailOf(1), detailOf(2)]);
      const team = createTeam(fetcher);
      team.toggle(indexCard(1));
      await settle();
      team.toggle(indexCard(2));
      await settle();
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(String(fetcher.mock.calls[1]?.[0])).toContain("ids=2");
      await team.retry();
      expect(fetcher).toHaveBeenCalledTimes(2);
    });
  });

  describe("figures", () => {
    it("are unknown until the details are here", () => {
      const team = createTeam(serveCards([]));
      team.toggle(indexCard(1));
      expect(team.purePower()).toBe(-1);
      expect(team.skillRates).toEqual([0]);
    });

    it("add up the members' parameters and read each member's skill", async () => {
      const team = createTeam(serveCards([detailOf(1), detailOf(2, { scoreUp: [60, 65] })]));
      team.toggle(indexCard(1));
      team.toggle(indexCard(2));
      await settle();
      // Each card: 1000 + 2000 + 3000 + (100 + 200) x 3 side stories = 6900.
      expect(team.purePower()).toBe(13_800);
      expect(team.skillRates).toEqual([30, 60]);
    });
  });

  describe("editing", () => {
    it("patches one member's state and ignores a missing place", () => {
      const team = createTeam(serveCards([]));
      team.toggle(indexCard(1));
      team.update(0, { level: 15, skillLevel: 4 });
      team.update(3, { level: 1 });
      expect(team.states).toEqual([expect.objectContaining({ level: 15, skillLevel: 4 })]);
      expect(team.size).toBe(1);
    });

    it("moves a member to the leader's place", () => {
      const team = createTeam(serveCards([]));
      for (const id of [1, 2, 3]) team.toggle(indexCard(id));
      team.setLeader(2);
      expect(team.cardIds).toEqual([3, 1, 2]);
    });

    it("keeps the order for the leader itself or a place outside the team", () => {
      const team = createTeam(serveCards([]));
      for (const id of [1, 2, 3]) team.toggle(indexCard(id));
      team.setLeader(0);
      team.setLeader(-1);
      team.setLeader(3);
      expect(team.cardIds).toEqual([1, 2, 3]);
    });

    it("removes a member and clears the team", () => {
      const team = createTeam(serveCards([]));
      for (const id of [1, 2, 3]) team.toggle(indexCard(id));
      team.remove(1);
      expect(team.cardIds).toEqual([1, 3]);
      team.clear();
      expect(team.size).toBe(0);
    });
  });

  describe("saved teams", () => {
    const state = (cardId: number) => ({
      cardId,
      level: 20,
      masterRank: 1,
      skillLevel: 2,
      story1Unlock: true,
      story2Unlock: false,
      trainable: false,
      trained: false
    });

    it("loads an entry's members, at most five, and returns its saved power", async () => {
      const fetcher = serveCards([1, 2, 3, 4, 5].map((id) => detailOf(id)));
      const team = createTeam(fetcher);
      const entry: SavedTeam = {
        teamCards: [1, 2, 3, 4, 5, 6],
        teamCardsStates: [1, 2, 3, 4, 5, 6].map(state),
        teamTotalPower: 123_456
      };
      expect(team.load(entry, () => undefined)).toBe(123_456);
      expect(team.cardIds).toEqual([1, 2, 3, 4, 5]);
      expect(team.states[0]).not.toBe(entry.teamCardsStates[0]);
      await settle();
      expect(team.ready).toBe(true);
    });

    it("migrates an old entry with the index card, else the loaded details", async () => {
      const team = createTeam(serveCards([detailOf(7, { rarityType: "rarity_4" })]));
      team.toggle(indexCard(7, "rarity_4"));
      await settle();
      team.clear();
      const old = { cardId: 7, level: 55, skillLevel: 1 } as SavedTeam["teamCardsStates"][number];
      team.load({ teamCards: [7], teamCardsStates: [old], teamTotalPower: 1 }, () => undefined);
      // The details say four stars, so a level past 50 means the card was trained.
      expect(team.states[0]).toMatchObject({ trainable: true, trained: true, masterRank: 0 });

      const found = createTeam(serveCards([]));
      found.load({ teamCards: [7], teamCardsStates: [old], teamTotalPower: 1 }, (id) =>
        id === 7 ? indexCard(7, "rarity_2") : undefined
      );
      expect(found.states[0]).toMatchObject({ trainable: false, trained: true });
    });

    it("writes the team back as an entry with the given power", () => {
      const team = createTeam(serveCards([]));
      team.toggle(indexCard(2), state(2));
      team.toggle(indexCard(1), state(1));
      const entry = team.toEntry(9_999);
      expect(entry).toEqual({
        teamCards: [2, 1],
        teamCardsStates: [state(2), state(1)],
        teamTotalPower: 9_999
      });
      expect(entry.teamCardsStates[0]).not.toBe(team.states[0]);
    });
  });
});
