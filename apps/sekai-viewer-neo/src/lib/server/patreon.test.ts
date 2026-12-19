import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ PATREON_ACCESS_TOKEN: "", PATREON_CAMPAIGN_ID: "" }));
vi.mock("$app/env/private", () => env);

const member = (name: string | null, status: string, tiers: string[]) => ({
  type: "member",
  attributes: { full_name: name, patron_status: status },
  relationships: { currently_entitled_tiers: { data: tiers.map((id) => ({ id, type: "tier" })) } }
});
const tier = (id: string, title: string, amount: number) => ({
  id,
  type: "tier",
  attributes: { title, amount_cents: amount }
});

const page1 = {
  data: [
    member("Yuki", "active_patron", ["t1"]),
    member("ann", "active_patron", ["t2"]),
    member("Bob", "active_patron", ["t1", "t2"]),
    member("Gone", "former_patron", ["t2"]),
    member(null, "active_patron", ["t2"]),
    member("  ", "active_patron", ["t2"])
  ],
  included: [tier("t1", "Happy", 300), tier("t2", "Yay", 1000)],
  meta: { pagination: { cursors: { next: "c2" } } }
};
const page2 = {
  data: [member("Cleo", "active_patron", [])],
  meta: { pagination: { cursors: { next: null } } }
};

beforeEach(() => {
  vi.resetModules();
  env.PATREON_ACCESS_TOKEN = "";
  env.PATREON_CAMPAIGN_ID = "";
});

describe("supporterTiers", () => {
  it("groups paying members with a name by their highest tier, highest first", async () => {
    const { supporterTiers } = await import("./patreon.js");
    expect(supporterTiers([page1, page2])).toEqual([
      { title: "Yay", amountCents: 1000, names: ["ann", "Bob"] },
      { title: "Happy", amountCents: 300, names: ["Yuki"] },
      { title: null, amountCents: 0, names: ["Cleo"] }
    ]);
  });
});

describe("loadSupporters", () => {
  it("is null without a token or a campaign", async () => {
    const { loadSupporters } = await import("./patreon.js");
    const fetcher = vi.fn<typeof fetch>();
    expect(await loadSupporters(fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("reads every page once and keeps the list for an hour", async () => {
    env.PATREON_ACCESS_TOKEN = "token";
    env.PATREON_CAMPAIGN_ID = "42";
    const { loadSupporters } = await import("./patreon.js");
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(page1))
      .mockResolvedValueOnce(Response.json(page2));
    const tiers = await loadSupporters(fetcher);
    expect(tiers?.map((group) => group.names)).toEqual([["ann", "Bob"], ["Yuki"], ["Cleo"]]);
    expect(await loadSupporters(fetcher)).toBe(tiers);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [first, init] = fetcher.mock.calls[0] ?? [];
    const url = new URL(String(first));
    expect(url.pathname).toBe("/api/oauth2/v2/campaigns/42/members");
    expect(url.searchParams.get("include")).toBe("currently_entitled_tiers");
    expect(new URL(String(fetcher.mock.calls[1]?.[0])).searchParams.get("page[cursor]")).toBe("c2");
    expect(init?.headers).toEqual({ authorization: "Bearer token" });
  });

  it("is null when Patreon fails before ever answering", async () => {
    env.PATREON_ACCESS_TOKEN = "token";
    env.PATREON_CAMPAIGN_ID = "42";
    const { loadSupporters } = await import("./patreon.js");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 401 }));
    expect(await loadSupporters(fetcher)).toBeNull();
    expect(error).toHaveBeenCalledOnce();
  });
});
