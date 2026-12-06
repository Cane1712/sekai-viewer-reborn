import { describe, expect, it } from "vitest";
import { getMissionOverviewTotal } from "./mission-overview";

describe("getMissionOverviewTotal", () => {
  it("adds the totals once every family is ready", () => {
    expect(
      getMissionOverviewTotal([
        { status: "ready", total: 400 },
        { status: "ready", total: 580 },
        { status: "ready", total: 28 }
      ])
    ).toBe(1008);
  });

  it("waits for families that are still loading or missing", () => {
    expect(
      getMissionOverviewTotal([
        { status: "ready", total: 400 },
        { status: "loading", total: null }
      ])
    ).toBeNull();
    expect(getMissionOverviewTotal([{ status: "ready", total: 400 }, undefined])).toBeNull();
  });

  it("gives no total when a family failed or has no total", () => {
    expect(
      getMissionOverviewTotal([
        { status: "ready", total: 400 },
        { status: "error", total: null }
      ])
    ).toBeNull();
    expect(getMissionOverviewTotal([{ status: "ready", total: null }])).toBeNull();
  });

  it("gives no total without families", () => {
    expect(getMissionOverviewTotal([])).toBeNull();
  });

  it("counts a family with no missions", () => {
    expect(
      getMissionOverviewTotal([
        { status: "ready", total: 0 },
        { status: "ready", total: 3 }
      ])
    ).toBe(3);
  });
});
