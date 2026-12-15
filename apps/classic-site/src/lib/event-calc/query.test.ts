import { describe, expect, it } from "vitest";
import {
  buildEventCalcQuery,
  defaultEventCalcInputs,
  isEventCalcRequest,
  parseEventCalcQuery
} from "./query";

describe("event planner query", () => {
  it("uses classic's defaults for an empty query", () => {
    expect(parseEventCalcQuery(new URLSearchParams())).toEqual(defaultEventCalcInputs());
    expect(defaultEventCalcInputs()).toMatchObject({
      currentPoint: 10_000,
      targetPoint: 1_000_000,
      difficulty: "master",
      songMode: "all_songs",
      playMode: "solo",
      eventMode: "existed"
    });
  });

  it("round-trips every input through the query", () => {
    const inputs = {
      ...defaultEventCalcInputs(),
      teamPower: 250_000,
      skills: [120, 100, 80, 60, 40],
      eventMode: "custom" as const,
      customType: "cheerful_carnival" as const,
      boostCost: 3,
      eventBonusRate: 150,
      playMode: "multi" as const,
      teamAvgPower: 230_000,
      songMode: "only_one" as const,
      musicId: 74,
      difficulty: "expert" as const,
      currentPoint: 500,
      targetPoint: 9000
    };
    const query = buildEventCalcQuery(inputs);
    expect(isEventCalcRequest(query)).toBe(true);
    expect(parseEventCalcQuery(query)).toEqual(inputs);
  });

  it("keeps the default for invalid or out-of-range values", () => {
    const inputs = parseEventCalcQuery(
      new URLSearchParams({
        power: "-5",
        skills: "abc,20",
        boost: "11",
        bonus: "-1",
        play: "auto",
        difficulty: "append",
        eventId: "0"
      })
    );
    expect(inputs.teamPower).toBe(0);
    expect(inputs.skills).toEqual([0, 20, 0, 0, 0]);
    expect(inputs.boostCost).toBe(0);
    expect(inputs.eventBonusRate).toBe(0);
    expect(inputs.playMode).toBe("solo");
    expect(inputs.difficulty).toBe("master");
    expect(inputs.eventId).toBeNull();
    expect(isEventCalcRequest(new URLSearchParams())).toBe(false);
  });

  it("keeps a team bonus above 250%", () => {
    // Five four-star cards at master rank 5 with a 50% deck bonus each: 5 x (50 + 25).
    const inputs = { ...defaultEventCalcInputs(), eventBonusRate: 375 };
    expect(parseEventCalcQuery(buildEventCalcQuery(inputs)).eventBonusRate).toBe(375);
    expect(parseEventCalcQuery(new URLSearchParams({ bonus: "412.5" })).eventBonusRate).toBe(412.5);
  });
});
