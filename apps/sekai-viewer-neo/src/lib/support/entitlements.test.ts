import { describe, expect, it } from "vitest";
import {
  entitlementsOf,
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
    ).toEqual({ available: ["patreon", "kofi"], linked: ["kofi"], hidden: false });
    expect(linksOf({ available: [], links: [], hidden: true })?.hidden).toBe(true);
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
