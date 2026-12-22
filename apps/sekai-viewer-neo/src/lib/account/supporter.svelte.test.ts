// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jwt } from "#lib/test/jwt.js";

vi.mock("$app/env", () => ({ browser: true, dev: false }));

const until = new Date(Date.now() + 86_400_000).toISOString();
const running = { level: 2, until, adFree: { until }, sources: ["patreon"] };
const none = { level: 0, until: null, adFree: { until: null }, sources: [] };
const allLinks = { available: ["patreon", "kofi", "afdian"], links: [{ provider: "patreon" }] };

type Answer = { status?: number; body?: unknown };
let answers: Record<string, Answer | (() => Promise<Answer>)>;
let fetch: ReturnType<typeof vi.fn>;

const who = (sub = "u1") => ({ sub, token: vi.fn(async (): Promise<string | null> => "t") });
const saved = () => JSON.parse(localStorage.getItem("neo_entitlements") ?? "null");
const adFree = () => document.documentElement.hasAttribute("data-ad-free");
const calls = (call: string) =>
  fetch.mock.calls.filter(([url, init]) => `${init.method} ${url}` === `${call}`);

const fresh = async () => {
  vi.resetModules();
  return import("./supporter.svelte.js");
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute("data-ad-free");
  answers = {
    "GET /api/account/entitlements": { body: running },
    "GET /api/account/links": { body: allLinks }
  };
  fetch = vi.fn(async (url: string, init: RequestInit) => {
    const entry = answers[`${init.method} ${url}`];
    if (!entry) throw new Error("offline");
    const { status = 200, body } = typeof entry === "function" ? await entry() : entry;
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Makes `call` wait for its answer; the result gives it. */
const hold = (call: string): ((answer: Answer) => void) => {
  let release: (answer: Answer) => void = () => {};
  const held = new Promise<Answer>((resolve) => (release = resolve));
  answers[call] = () => held;
  return release;
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("entitlements", () => {
  it("are read on sign-in, saved for the head script and dropped on sign-out", async () => {
    const { supporter } = await fresh();
    supporter.follow(who());
    expect(supporter.level).toBeNull();
    await vi.waitFor(() => expect(supporter.level).toBe(2));
    expect(saved()).toEqual({ sub: "u1", ...running });
    expect(adFree()).toBe(true);
    expect(fetch.mock.calls[0]?.[1].headers).toEqual({ authorization: "Bearer t" });
    supporter.leave();
    expect(supporter.level).toBeNull();
    expect(saved()).toBeNull();
    expect(adFree()).toBe(false);
  });

  it("show what was saved for this account at once, and nobody else's", async () => {
    localStorage.setItem("neo_entitlements", JSON.stringify({ sub: "u1", ...running }));
    answers = {};
    const { supporter } = await fresh();
    supporter.follow(who());
    expect(supporter.level).toBe(2);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(supporter.level).toBe(2);
    supporter.follow(who("u2"));
    expect(supporter.level).toBeNull();
    expect(saved()).toBeNull();
  });

  it("are not asked again right after they were read", async () => {
    const { supporter } = await fresh();
    supporter.follow(who());
    await vi.waitFor(() => expect(supporter.level).toBe(2));
    await supporter.refresh();
    expect(calls("GET /api/account/entitlements")).toHaveLength(1);
  });

  it("drop an answer for a sign-in that is over", async () => {
    let release: (answer: Answer) => void = () => {};
    answers["GET /api/account/entitlements"] = () =>
      new Promise<Answer>((resolve) => (release = resolve));
    const { supporter } = await fresh();
    supporter.follow(who());
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    supporter.leave();
    release({ body: running });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(supporter.level).toBeNull();
    expect(saved()).toBeNull();
  });

  it("drop an older answer that comes after a newer one", async () => {
    let release: (answer: Answer) => void = () => {};
    answers["GET /api/account/entitlements"] = () =>
      new Promise<Answer>((resolve) => (release = resolve));
    answers["POST /api/account/links/kofi"] = { body: { ...running, level: 4 } };
    const { supporter } = await fresh();
    supporter.follow(who());
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await supporter.finishCode("kofi", "123456");
    release({ body: none });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(supporter.level).toBe(4);
  });
});

describe("a token of someone else", () => {
  it("is never used for the account followed", async () => {
    const { supporter } = await fresh();
    supporter.follow({ sub: "u2", token: async () => jwt({ sub: "u1" }) });
    await expect(supporter.unlink("patreon")).rejects.toThrow();
    await settle();
    expect(fetch).not.toHaveBeenCalled();
    expect(saved()).toBeNull();
    supporter.follow({ sub: "u1", token: async () => jwt({ sub: "u1" }) });
    await vi.waitFor(() => expect(supporter.level).toBe(2));
  });
});

describe("links", () => {
  it("are read, and say when they cannot be", async () => {
    const { supporter } = await fresh();
    supporter.follow(who());
    await supporter.loadLinks();
    expect(supporter.links).toEqual({
      available: ["patreon", "kofi", "afdian"],
      linked: ["patreon"],
      hidden: false
    });
    answers["GET /api/account/links"] = { status: 502, body: { code: null } };
    supporter.follow(who("u2"));
    await supporter.loadLinks();
    expect(supporter.links).toBeNull();
    expect(supporter.linksFailed).toBe(true);
  });

  it("send a code in the interface language and link with it", async () => {
    answers["POST /api/account/links/kofi/start"] = { status: 204 };
    answers["POST /api/account/links/afdian/start"] = { status: 204 };
    answers["POST /api/account/links/kofi"] = { body: { ...running, level: 3 } };
    const { supporter } = await fresh();
    supporter.follow(who());
    await supporter.loadLinks();
    await supporter.sendCode("kofi", "a@b.test");
    await supporter.sendCode("afdian", "202612220001");
    const bodies = fetch.mock.calls
      .filter(([url]) => url.endsWith("/start"))
      .map(([, init]) => JSON.parse(init.body));
    expect(bodies).toEqual([
      { email: "a@b.test", language: "en" },
      { orderNumber: "202612220001", language: "en" }
    ]);
    await supporter.finishCode("kofi", "123456");
    expect(supporter.level).toBe(3);
    expect(supporter.links?.linked).toEqual(["patreon", "kofi"]);
  });

  it("take the visitor off the public supporters, and say so after a link", async () => {
    answers["PUT /api/account/supporter-list"] = { body: { hidden: true } };
    answers["POST /api/account/links/kofi"] = { body: running };
    const { supporter } = await fresh();
    supporter.follow(who());
    await supporter.loadLinks();
    await supporter.setHidden(true);
    expect(supporter.links?.hidden).toBe(true);
    const [, init] = calls("PUT /api/account/supporter-list")[0] ?? [];
    expect(JSON.parse(init.body)).toEqual({ hidden: true });

    // sekai-api knows whether the account just linked was hidden before.
    supporter.follow(who("u2"));
    await supporter.loadLinks();
    answers["GET /api/account/links"] = { body: { ...allLinks, hidden: true } };
    await supporter.finishCode("kofi", "123456");
    await vi.waitFor(() => expect(supporter.links?.hidden).toBe(true));

    // Without that answer it is not known.
    answers["GET /api/account/links"] = { status: 502 };
    await supporter.finishCode("kofi", "123456");
    await vi.waitFor(() => expect(supporter.linksFailed).toBe(true));

    answers["DELETE /api/account/links/patreon"] = { status: 204 };
    answers["DELETE /api/account/links/kofi"] = { status: 204 };
    await supporter.unlink("patreon");
    expect(supporter.links?.hidden).toBe(true);
    await supporter.unlink("kofi");
    expect(supporter.links?.hidden).toBe(false);
  });

  it("say whether a hide was done when its answer is lost", async () => {
    answers["PUT /api/account/supporter-list"] = { status: 502 };
    const { supporter } = await fresh();
    supporter.follow(who());
    await supporter.loadLinks();
    await expect(supporter.setHidden(true)).rejects.toThrow();
    expect(supporter.links?.hidden).toBe(false);
    answers["GET /api/account/links"] = { body: { ...allLinks, hidden: true } };
    await supporter.setHidden(true);
    expect(supporter.links?.hidden).toBe(true);
    answers["GET /api/account/links"] = { status: 502 };
    await expect(supporter.setHidden(true)).rejects.toThrow();
  });

  it("keep a hide whose answer was lost when an older read comes late", async () => {
    answers["PUT /api/account/supporter-list"] = { status: 502 };
    const { supporter } = await fresh();
    supporter.follow(who());
    await supporter.loadLinks();
    const old = hold("GET /api/account/links");
    const reading = supporter.loadLinks();
    await vi.waitFor(() => expect(calls("GET /api/account/links")).toHaveLength(2));
    answers["GET /api/account/links"] = { body: { ...allLinks, hidden: true } };
    await supporter.setHidden(true);
    old({ body: { ...allLinks, hidden: false } });
    await reading;
    expect(supporter.links?.hidden).toBe(true);
  });

  it("pass on why a code was refused", async () => {
    answers["POST /api/account/links/kofi"] = {
      status: 400,
      body: { code: "INVALID_LINK_CODE" }
    };
    const { supporter, problemKey, problemOf } = await fresh();
    supporter.follow(who());
    const error = await supporter.finishCode("kofi", "1").catch((reason: unknown) => reason);
    expect(problemKey(problemOf(error))).toBe("support.link.problem.code");
    expect(problemKey(problemOf(new Error("x")))).toBe("support.link.problem.other");
  });

  it("are removed, and the perks read again", async () => {
    answers["DELETE /api/account/links/patreon"] = { status: 204 };
    const { supporter } = await fresh();
    supporter.follow(who());
    await supporter.loadLinks();
    await vi.waitFor(() => expect(supporter.level).toBe(2));
    answers["GET /api/account/entitlements"] = { body: none };
    await supporter.unlink("patreon");
    expect(supporter.links?.linked).toEqual([]);
    expect(supporter.level).toBeNull();
    expect(adFree()).toBe(false);
  });

  it("win over a read asked for while they were made", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { supporter } = await fresh();
    supporter.follow(who());
    await vi.waitFor(() => expect(supporter.level).toBe(2));
    const linked = hold("POST /api/account/links/kofi");
    const linking = supporter.finishCode("kofi", "123456");
    vi.setSystemTime(Date.now() + 6 * 60_000);
    answers["GET /api/account/entitlements"] = { body: none };
    await supporter.refresh();
    expect(supporter.level).toBeNull();
    linked({ body: { ...running, level: 4 } });
    await linking;
    expect(supporter.level).toBe(4);
    expect(adFree()).toBe(true);
    vi.useRealTimers();
  });

  it("are asked for again when one was removed meanwhile", async () => {
    answers["DELETE /api/account/links/patreon"] = { status: 204 };
    const { supporter } = await fresh();
    supporter.follow(who());
    const old = hold("GET /api/account/links");
    const loading = supporter.loadLinks();
    await vi.waitFor(() => expect(calls("GET /api/account/links")).toHaveLength(1));
    await supporter.unlink("patreon");
    answers["GET /api/account/links"] = { body: { ...allLinks, links: [] } };
    old({ body: allLinks });
    await loading;
    expect(supporter.links?.linked).toEqual([]);
  });

  it("ask nothing without a token", async () => {
    const { supporter } = await fresh();
    await expect(supporter.unlink("kofi")).rejects.toThrow();
    supporter.follow({ sub: "u1", token: async () => null });
    await expect(supporter.sendCode("kofi", "a@b.test")).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("tickets", () => {
  const ticket = (id: string) => ({ id, level: 2, days: 31, expiresAt: until, hasCode: false });
  const ids = (tickets: readonly { id: string }[] | null) => tickets?.map((each) => each.id);
  const signedIn = async () => {
    answers["GET /api/account/tickets"] = { body: { tickets: [ticket("a"), ticket("b")] } };
    const { supporter } = await fresh();
    supporter.follow(who());
    await supporter.loadTickets();
    return supporter;
  };

  it("are read, used and dropped with the sign-in", async () => {
    answers["POST /api/account/tickets/a/use"] = { body: { ...running, level: 3 } };
    const supporter = await signedIn();
    expect(ids(supporter.tickets)).toEqual(["a", "b"]);
    await supporter.useTicket("a");
    expect(ids(supporter.tickets)).toEqual(["b"]);
    expect(supporter.level).toBe(3);
    supporter.leave();
    expect(supporter.tickets).toBeNull();
  });

  it("give a code to pass on", async () => {
    answers["POST /api/account/tickets/b/code"] = { body: { code: "7K3M-9QXA-2B4C-HJ5T" } };
    const supporter = await signedIn();
    await expect(supporter.ticketCode("b")).resolves.toBe("7K3M-9QXA-2B4C-HJ5T");
    expect(supporter.tickets?.map((each) => each.hasCode)).toEqual([false, true]);
    answers["POST /api/account/tickets/b/code"] = { body: {} };
    await expect(supporter.ticketCode("b")).rejects.toThrow();
  });

  it("are read again after a code was redeemed or an account linked", async () => {
    answers["POST /api/account/tickets/redeem"] = { body: { ...running, level: 1 } };
    answers["POST /api/account/links/kofi"] = { body: running };
    const supporter = await signedIn();
    answers["GET /api/account/tickets"] = { body: { tickets: [] } };
    await supporter.redeem("x");
    expect(supporter.level).toBe(1);
    await vi.waitFor(() => expect(supporter.tickets).toEqual([]));
    answers["GET /api/account/tickets"] = { body: { tickets: [ticket("c")] } };
    await supporter.finishCode("kofi", "123456");
    await vi.waitFor(() => expect(ids(supporter.tickets)).toEqual(["c"]));
  });

  it("drop an answer asked for before one was used", async () => {
    answers["POST /api/account/tickets/a/use"] = { body: running };
    const supporter = await signedIn();
    const old = hold("GET /api/account/tickets");
    const loading = supporter.loadTickets();
    await supporter.useTicket("a");
    answers["GET /api/account/tickets"] = { body: { tickets: [ticket("b")] } };
    old({ body: { tickets: [ticket("a"), ticket("b")] } });
    await loading;
    expect(ids(supporter.tickets)).toEqual(["b"]);
  });

  it("are asked for again when an account was linked while they were read", async () => {
    answers["POST /api/account/links/kofi"] = { body: running };
    const { supporter } = await fresh();
    supporter.follow(who());
    const old = hold("GET /api/account/tickets");
    const loading = supporter.loadTickets();
    await supporter.finishCode("kofi", "123456");
    answers["GET /api/account/tickets"] = { body: { tickets: [ticket("c")] } };
    old({ body: { tickets: [] } });
    await loading;
    expect(ids(supporter.tickets)).toEqual(["c"]);
  });

  it("keep the newest list when an older answer or failure comes late", async () => {
    answers["POST /api/account/tickets/redeem"] = { body: running };
    for (const late of [{ body: { tickets: [ticket("a")] } }, { status: 502 }]) {
      const supporter = await signedIn();
      const old = hold("GET /api/account/tickets");
      const loading = supporter.loadTickets();
      await vi.waitFor(() => expect(calls("GET /api/account/tickets").length).toBeGreaterThan(1));
      answers["GET /api/account/tickets"] = { body: { tickets: [ticket("b")] } };
      await supporter.redeem("x");
      await vi.waitFor(() => expect(ids(supporter.tickets)).toEqual(["b"]));
      old(late);
      await loading;
      expect(ids(supporter.tickets)).toEqual(["b"]);
      expect(supporter.ticketsFailed).toBe(false);
      fetch.mockClear();
      answers["GET /api/account/tickets"] = { body: { tickets: [ticket("a"), ticket("b")] } };
    }
  });

  it("show what the visitor has when the answer to a use is lost", async () => {
    answers["GET /api/account/entitlements"] = { body: none };
    for (const [path, run] of [
      ["a/use", (each) => each.useTicket("a")],
      ["redeem", (each) => each.redeem("x")]
    ] as [string, (each: Awaited<ReturnType<typeof signedIn>>) => Promise<void>][]) {
      const supporter = await signedIn();
      await vi.waitFor(() => expect(saved()?.level).toBe(0));
      answers[`POST /api/account/tickets/${path}`] = { status: 502 };
      answers["GET /api/account/entitlements"] = { body: running };
      answers["GET /api/account/tickets"] = { body: { tickets: [ticket("b")] } };
      await expect(run(supporter)).rejects.toThrow();
      await vi.waitFor(() => expect(supporter.level).toBe(2));
      await vi.waitFor(() => expect(ids(supporter.tickets)).toEqual(["b"]));
      answers["GET /api/account/entitlements"] = { body: none };
      supporter.leave();
    }
  });

  it("leave the entitlements alone when a code was refused for another reason", async () => {
    const supporter = await signedIn();
    answers["POST /api/account/tickets/redeem"] = { status: 429, body: { code: "TOO_MANY_TRIES" } };
    await expect(supporter.redeem("x")).rejects.toThrow();
    await settle();
    expect(calls("GET /api/account/entitlements")).toHaveLength(1);
  });

  it("end on the newest entitlements when two were used at once", async () => {
    const supporter = await signedIn();
    const first = hold("POST /api/account/tickets/a/use");
    const second = hold("POST /api/account/tickets/b/use");
    const uses = [supporter.useTicket("a"), supporter.useTicket("b")];
    await vi.waitFor(() => expect(calls("POST /api/account/tickets/b/use")).toHaveLength(1));
    answers["GET /api/account/entitlements"] = { body: { ...running, level: 4 } };
    second({ body: { ...running, level: 4 } });
    first({ body: running });
    await Promise.all(uses);
    await vi.waitFor(() => expect(supporter.level).toBe(4));
  });

  it("say when they cannot be read", async () => {
    const supporter = await signedIn();
    answers["GET /api/account/tickets"] = { status: 502 };
    await supporter.loadTickets();
    expect(supporter.ticketsFailed).toBe(true);
    expect(ids(supporter.tickets)).toEqual(["a", "b"]);
  });
});

describe("Patreon", () => {
  const redirectUri = `${window.location.origin}/link/patreon`;

  it("links with the answer it came back with and returns to the page left", async () => {
    answers["POST /api/account/links/patreon"] = { body: running };
    sessionStorage.setItem("neo_link_from", "/library?cat=cards");
    const { supporter } = await fresh();
    supporter.follow(who());
    answers["GET /api/account/links"] = { body: { ...allLinks, links: [] } };
    await supporter.loadLinks();
    const from = await supporter.finishPatreon(new URLSearchParams("code=c&state=s"));
    expect(supporter.links?.linked).toEqual(["patreon"]);
    expect(from).toBe("/library?cat=cards");
    expect(sessionStorage.getItem("neo_link_from")).toBeNull();
    expect(supporter.patreonProblem).toBeNull();
    const [, init] = calls("POST /api/account/links/patreon")[0] ?? [];
    expect(JSON.parse(init.body)).toEqual({ code: "c", state: "s", redirectUri });
  });

  it("says when it was not linked, but not when the visitor said no", async () => {
    answers["POST /api/account/links/patreon"] = {
      status: 400,
      body: { code: "INVALID_LINK_STATE" }
    };
    sessionStorage.setItem("neo_link_from", "//evil.test");
    const { supporter } = await fresh();
    supporter.follow(who());
    expect(await supporter.finishPatreon(new URLSearchParams("code=c&state=s"))).toBe("/me");
    expect(supporter.patreonProblem).toBe("INVALID_LINK_STATE");
    supporter.follow(who("u2"));
    await supporter.finishPatreon(new URLSearchParams("error=access_denied&state=s"));
    expect(supporter.patreonProblem).toBeNull();
    await supporter.finishPatreon(new URLSearchParams());
    expect(supporter.patreonProblem).toBe("");
  });

  it("takes a refusal of an answer that linked before a reload as linked", async () => {
    answers["POST /api/account/links/patreon"] = { status: 400, body: { code: "LINK_REFUSED" } };
    answers["GET /api/account/entitlements"] = { body: none };
    const { supporter } = await fresh();
    supporter.follow(who());
    await vi.waitFor(() => expect(saved()?.level).toBe(0));
    answers["GET /api/account/entitlements"] = { body: running };
    await supporter.finishPatreon(new URLSearchParams("code=c&state=s"));
    expect(supporter.patreonProblem).toBeNull();
    expect(supporter.level).toBe(2);
    answers["GET /api/account/links"] = { body: { ...allLinks, links: [] } };
    await supporter.finishPatreon(new URLSearchParams("code=c&state=s"));
    expect(supporter.patreonProblem).toBe("LINK_REFUSED");
  });

  it("is left for, with the way back kept", async () => {
    const url = "https://www.patreon.com/oauth2/authorize?state=s";
    answers["POST /api/account/links/patreon/start"] = { body: { url } };
    const { supporter } = await fresh();
    supporter.follow(who());
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { origin: window.location.origin, assign } });
    await supporter.startPatreon("/library?cat=cards");
    expect(assign).toHaveBeenCalledWith(url);
    expect(sessionStorage.getItem("neo_link_from")).toBe("/library?cat=cards");
  });

  it("refuses to leave for a page that is not Patreon's", async () => {
    answers["POST /api/account/links/patreon/start"] = { body: { url: "https://evil.test/" } };
    const { supporter } = await fresh();
    supporter.follow(who());
    await expect(supporter.startPatreon("/me")).rejects.toThrow();
    const [, init] = calls("POST /api/account/links/patreon/start")[0] ?? [];
    expect(JSON.parse(init.body)).toEqual({ redirectUri });
    expect(sessionStorage.getItem("neo_link_from")).toBeNull();
  });
});
