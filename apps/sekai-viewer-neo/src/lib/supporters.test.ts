import { describe, expect, it } from "vitest";
import { topSupporters, type SupporterSite } from "./supporters.js";

const tier = (title: string | null, amountCents: number, names: string[], tips?: true) => ({
  title,
  amountCents,
  names,
  ...(tips ? { tips } : {})
});

describe("top supporters", () => {
  it("takes Patreon's best-paying tier with someone in it", () => {
    const sites: SupporterSite[] = [
      {
        site: "Patreon",
        tiers: [tier("Happy", 300, ["C"]), tier("Yay", 2000, []), tier("Lucky", 1000, ["A", "B"])]
      },
      { site: "Ko-fi", tiers: [tier("Gold", 0, ["K"]), tier(null, 0, ["T"], true)] },
      { site: "afdian", tiers: [tier("Big", 3000, ["F"])] }
    ];
    expect(topSupporters(sites)).toEqual({ title: "Lucky", names: ["A", "B"] });
  });

  it("is null without Patreon supporters", () => {
    expect(topSupporters([])).toBeNull();
    expect(topSupporters([{ site: "Ko-fi", tiers: [tier("Gold", 0, ["K"])] }])).toBeNull();
  });
});
