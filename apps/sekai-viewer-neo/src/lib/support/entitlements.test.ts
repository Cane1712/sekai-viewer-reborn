import { describe, expect, it } from "vitest";
import {
  entitlementsOf,
  levelOfTier,
  linksOf,
  runningLevel,
  savedEntitlements,
  ticketsOf,
  type Entitlements
} from "./entitlements.js";

const until = "2027-01-22T00:00:00.000Z";
const running: Entitlements = {
  level: 3,
  until,
  adFree: { until },
  sources: ["patreon", "ticket"]
};

describe("entitlementsOf", () => {
  it("reads sekai-api's answer", () => {
    expect(entitlementsOf({ ...running, sources: ["patreon", "new-site", "ticket"] })).toEqual(
      running
    );
    expect(entitlementsOf({ level: 0, until: null, adFree: { until: null }, sources: [] })).toEqual(
      { level: 0, until: null, adFree: { until: null }, sources: [] }
    );
  });

  it("refuses another answer and drops a time that is none", () => {
    for (const value of [null, [], "x", {}, { level: 5 }, { level: "2" }]) {
      expect(entitlementsOf(value)).toBeNull();
    }
    expect(entitlementsOf({ level: 2, until: "soon" })).toEqual({
      level: 2,
      until: null,
      adFree: { until: null },
      sources: []
    });
  });
});

describe("ticketsOf", () => {
  it("keeps the tickets it can read", () => {
    const ticket = { id: "t1", level: 2, days: 31, expiresAt: until, hasCode: false };
    expect(
      ticketsOf({ tickets: [ticket, { ...ticket, level: 9 }, { ...ticket, expiresAt: "x" }, null] })
    ).toEqual([ticket]);
    for (const value of [null, {}, { tickets: "x" }]) expect(ticketsOf(value)).toBeNull();
  });
});

describe("linksOf", () => {
  it("keeps the sites this page knows", () => {
    expect(
      linksOf({
        available: ["patreon", "kofi", "other"],
        links: [{ provider: "kofi", linkedAt: until }, { provider: "other" }, null]
      })
    ).toEqual({ available: ["patreon", "kofi"], linked: ["kofi"] });
    expect(linksOf({ available: ["patreon"] })).toBeNull();
    expect(linksOf(null)).toBeNull();
  });
});

describe("runningLevel", () => {
  it("ends with the support", () => {
    expect(runningLevel(running, Date.parse(until) - 1)).toBe(3);
    expect(runningLevel(running, Date.parse(until))).toBeNull();
    expect(runningLevel({ ...running, level: 0 }, 0)).toBeNull();
    expect(runningLevel({ ...running, until: null }, 0)).toBeNull();
    expect(runningLevel(null, 0)).toBeNull();
  });
});

describe("savedEntitlements", () => {
  it("only answers the account they were saved for", () => {
    const raw = JSON.stringify({ sub: "u1", ...running });
    expect(savedEntitlements(raw, "u1")).toEqual(running);
    expect(savedEntitlements(raw, "u2")).toBeNull();
    expect(savedEntitlements("{", "u1")).toBeNull();
    expect(savedEntitlements(null, "u1")).toBeNull();
  });
});

describe("levelOfTier", () => {
  const tier = (amountCents: number, title: string | null = "Tier") => ({ title, amountCents });

  it("goes by the monthly price on Patreon and 爱发电", () => {
    expect([100, 499, 500, 1000, 3500].map((cents) => levelOfTier("Patreon", tier(cents)))).toEqual(
      [1, 1, 2, 3, 4]
    );
    expect([500, 3000, 6800, 24800].map((fen) => levelOfTier("afdian", tier(fen)))).toEqual([
      1, 2, 3, 4
    ]);
    expect(levelOfTier("Patreon", tier(0))).toBeNull();
  });

  it("goes by the tier's name on Ko-fi", () => {
    expect(
      ["冒険者", "勇者", "支配者", "Other"].map((name) => levelOfTier("Ko-fi", tier(0, name)))
    ).toEqual([2, 3, 4, 1]);
  });

  it("has none for one-off support or outside a tier", () => {
    expect(levelOfTier("Ko-fi", { ...tier(0), tips: true })).toBeNull();
    expect(levelOfTier("Patreon", tier(700, null))).toBeNull();
  });
});
