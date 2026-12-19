import { describe, expect, it } from "vitest";
import { planEventTarget, type PlanYield } from "./index.js";

const row = (key: string, points: number, time: number | null = null): PlanYield => ({
  key,
  points,
  time
});

/** The least overshoot (then fewest plays) over every play vector, independent of the solver. */
const bruteOvershoot = (points: readonly number[], need: number, budget: number) => {
  let best: { overshoot: number; plays: number } | null = null;
  const visit = (index: number, plays: number, sum: number): void => {
    if (sum >= need) {
      const overshoot = sum - need;
      if (
        best === null ||
        overshoot < best.overshoot ||
        (overshoot === best.overshoot && plays < best.plays)
      ) {
        best = { overshoot, plays };
      }
      return;
    }
    if (index === points.length || plays === budget) return;
    for (let count = 0; plays + count <= budget; count += 1) {
      visit(index + 1, plays + count, sum + count * points[index]);
      if (sum + count * points[index] >= need) break;
    }
  };
  visit(0, 0, 0);
  return best;
};

describe("planEventTarget", () => {
  it("plans the fewest plays with the largest yield, closed by the smallest that fits", () => {
    const plan = planEventTarget({
      yields: [row("a", 1000), row("b", 700), row("c", 300)],
      target: 2250,
      objective: "fewestPlays"
    });
    expect(plan).toMatchObject({ status: "ready", plays: 3, total: 2300, overshoot: 50 });
    if (plan.status !== "ready") return;
    expect(plan.items).toEqual([
      { key: "a", plays: 2, points: 1000 },
      { key: "c", plays: 1, points: 300 }
    ]);
  });

  it("finds the least overshoot by table and matches a brute force", () => {
    const yields = [row("a", 997), row("b", 613), row("c", 421), row("d", 389)];
    for (const target of [1500, 2777, 4321, 9001]) {
      const plan = planEventTarget({ yields, target, objective: "leastOvershoot" });
      const expected = bruteOvershoot(
        yields.map((item) => item.points),
        target,
        60
      );
      expect(plan.status).toBe("ready");
      if (plan.status !== "ready" || expected === null) continue;
      expect(plan.overshoot).toBe((expected as { overshoot: number }).overshoot);
      expect(plan.total).toBeGreaterThanOrEqual(target);
    }
  });

  it("searches when the table would be too large, and still reaches the target exactly", () => {
    const yields = [row("a", 31_000), row("b", 29_500), row("c", 27_250)];
    const plan = planEventTarget({ yields, target: 6_000_000, objective: "leastOvershoot" });
    expect(plan.status).toBe("ready");
    if (plan.status !== "ready") return;
    expect(plan.total).toBeGreaterThanOrEqual(6_000_000);
    expect(plan.overshoot).toBeLessThan(250);
    expect(plan.items.reduce((sum, item) => sum + item.plays * item.points, 0)).toBe(plan.total);
  });

  it("finds the shortest time, preferring many short lives when quicker", () => {
    const plan = planEventTarget({
      yields: [row("long", 10, 10), row("short", 4, 3)],
      target: 20,
      objective: "shortestTime"
    });
    expect(plan).toMatchObject({ status: "ready", plays: 5, time: 15, total: 20 });
  });

  it("needs a time on every live for the shortest time", () => {
    expect(
      planEventTarget({ yields: [row("a", 10)], target: 20, objective: "shortestTime" })
    ).toMatchObject({ status: "unavailable", reason: "needs-time" });
  });

  it("refuses targets beyond the plays limit and invalid input", () => {
    expect(
      planEventTarget({
        yields: [row("a", 10)],
        target: 1000,
        objective: "fewestPlays",
        maxPlays: 5
      })
    ).toMatchObject({ status: "unavailable", reason: "plays-limit" });
    expect(
      planEventTarget({ yields: [row("a", 10)], target: 0, objective: "fewestPlays" })
    ).toMatchObject({ status: "unavailable", reason: "invalid-input" });
    expect(planEventTarget({ yields: [], target: 10, objective: "fewestPlays" })).toMatchObject({
      status: "unavailable",
      reason: "no-candidates"
    });
  });

  it("totals the time of a plan when every live has one", () => {
    const plan = planEventTarget({
      yields: [row("a", 500, 1500), row("b", 300, 900)],
      target: 1000,
      objective: "fewestPlays"
    });
    expect(plan).toMatchObject({ status: "ready", plays: 2, time: 3000 });
  });
});
