import { beforeEach, describe, expect, it, vi } from "vitest";
import { jwt } from "#lib/test/jwt.js";
import {
  ANSWER_STORAGE_KEY,
  AUTH_STORAGE_KEY,
  PENDING_STORAGE_KEY,
  Session,
  type SessionDeps
} from "./session.js";

const config = { issuer: "https://auth.test/realms/r", clientId: "neo" };
const PAGE = "https://neo.test/me?region=en";

class MemoryStorage {
  items = new Map<string, string>();
  getItem = (key: string): string | null => this.items.get(key) ?? null;
  setItem = (key: string, value: string): void => void this.items.set(key, value);
  removeItem = (key: string): void => void this.items.delete(key);
}

let local: MemoryStorage;
let session: MemoryStorage;
let now: number;
let fetch: ReturnType<typeof vi.fn>;
let go: ReturnType<typeof vi.fn<(url: string) => void>>;

const make = (overrides: Partial<SessionDeps> = {}): Session =>
  new Session({
    config,
    local,
    session,
    fetch: fetch as unknown as typeof globalThis.fetch,
    now: () => now,
    go,
    ...overrides
  });

const tokenAnswer = (claims: Record<string, unknown> = { sub: "u1", preferred_username: "miku" }) =>
  Response.json({
    access_token: "access",
    expires_in: 300,
    refresh_token: "refresh",
    refresh_expires_in: 1800,
    id_token: jwt(claims)
  });

/** Starts a sign-in and gives the URL Keycloak would send the browser back to. */
const returnWith = async (target: Session, answer: (state: string) => string): Promise<string> => {
  await target.signIn(PAGE, "ja-JP");
  const state = new URL(go.mock.calls.at(-1)?.[0] as string).searchParams.get("state") ?? "";
  return `${PAGE}#${answer(state)}`;
};

/** Finishes a sign-in as if the browser had come back to `href` (src/app.html keeps it). */
const complete = (target: Session, href: string) => {
  session.setItem(ANSWER_STORAGE_KEY, href);
  return target.completeSignIn();
};

const nonceOf = (): string =>
  new URL(go.mock.calls.at(-1)?.[0] as string).searchParams.get("nonce") ?? "";

beforeEach(() => {
  local = new MemoryStorage();
  session = new MemoryStorage();
  now = 1_000_000;
  fetch = vi.fn();
  go = vi.fn<(url: string) => void>();
});

describe("signing in", () => {
  it("goes to Keycloak with PKCE, remembering the attempt for this tab", async () => {
    await make().signIn(`${PAGE}#old`, "ja-JP");
    const url = new URL(go.mock.calls[0]?.[0] as string);
    expect(url.searchParams.get("redirect_uri")).toBe(PAGE);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("ui_locales")).toBe("ja-JP");
    const pending = JSON.parse(session.getItem(PENDING_STORAGE_KEY) ?? "{}");
    expect(pending.state).toBe(url.searchParams.get("state"));
    expect(pending.verifier).toMatch(/^[\w-]{64}$/);
  });

  it("trades the returned code and keeps the sign-in", async () => {
    const target = make();
    const href = await returnWith(target, (state) => `state=${state}&code=abc`);
    fetch.mockResolvedValue(
      tokenAnswer({ sub: "u1", preferred_username: "miku", nonce: nonceOf() })
    );
    expect(target.signInId()).toBeNull();
    expect(await complete(target, href)).toBe("signedIn");
    expect(target.signInId()).toMatch(/.{16}/);
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://auth.test/realms/r/protocol/openid-connect/token");
    const body = new URLSearchParams(init.body as URLSearchParams);
    expect(body.get("code")).toBe("abc");
    expect(body.get("redirect_uri")).toBe(PAGE);
    expect(target.profile()).toEqual({ sub: "u1", name: "miku" });
    expect(session.getItem(PENDING_STORAGE_KEY)).toBeNull();
    expect(JSON.parse(local.getItem(AUTH_STORAGE_KEY) ?? "{}").refreshToken).toBe("refresh");
    expect(await target.accessToken()).toBe("access");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("leaves fragments alone that answer no sign-in of this tab", async () => {
    const target = make();
    expect(await complete(target, `${PAGE}#state=x&code=y`)).toBe("none");
    await target.signIn(PAGE, "ja-JP");
    expect(await complete(target, `${PAGE}#state=other&code=y`)).toBe("none");
    expect(await complete(target, `${PAGE}#about`)).toBe("none");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails on a refusal, a bad answer, a wrong nonce or a network error", async () => {
    const cases: [(state: string) => string, () => void][] = [
      [(state) => `error=access_denied&state=${state}`, () => {}],
      [
        (state) => `state=${state}&code=c`,
        () => fetch.mockResolvedValue(new Response(null, { status: 400 }))
      ],
      [(state) => `state=${state}&code=c`, () => fetch.mockResolvedValue(Response.json({}))],
      [
        (state) => `state=${state}&code=c`,
        () => fetch.mockResolvedValue(tokenAnswer({ sub: "u", nonce: "wrong" }))
      ],
      [(state) => `state=${state}&code=c`, () => fetch.mockRejectedValue(new Error("offline"))]
    ];
    for (const [answer, arrange] of cases) {
      const target = make();
      const href = await returnWith(target, answer);
      arrange();
      expect(await complete(target, href)).toBe("failed");
      expect(target.profile()).toBeNull();
    }
  });

  it("fails when the ID token names nobody", async () => {
    const target = make();
    const href = await returnWith(target, (state) => `state=${state}&code=c`);
    fetch.mockResolvedValue(tokenAnswer({ nonce: nonceOf() }));
    expect(await complete(target, href)).toBe("failed");
  });
});

describe("tokens", () => {
  const store = (stored: Record<string, unknown>): void =>
    local.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        refreshToken: "r0",
        refreshExpiresAt: now + 60_000,
        idToken: jwt({ sub: "u1" }),
        profile: { sub: "u1", name: "miku" },
        signInId: "in1",
        ...stored
      })
    );

  it("refreshes once for callers at the same time and keeps the new tokens", async () => {
    store({});
    fetch.mockResolvedValue(
      Response.json({ access_token: "a1", expires_in: 300, refresh_token: "r1" })
    );
    const target = make();
    const [first, second] = await Promise.all([target.accessToken(), target.accessToken()]);
    expect(first).toBe("a1");
    expect(second).toBe("a1");
    expect(fetch).toHaveBeenCalledTimes(1);
    const stored = JSON.parse(local.getItem(AUTH_STORAGE_KEY) ?? "{}");
    expect(stored.refreshToken).toBe("r1");
    expect(stored.profile).toEqual({ sub: "u1", name: "u1" });
    expect(target.signInId()).toBe("in1");
    now += 280_000;
    fetch.mockResolvedValue(
      Response.json({ access_token: "a2", expires_in: 300, refresh_token: "r2" })
    );
    expect(await target.accessToken()).toBe("a2");
  });

  it("never gives one sign-in the token of another", async () => {
    store({});
    fetch.mockResolvedValueOnce(
      Response.json({ access_token: "a1", expires_in: 300, refresh_token: "r1" })
    );
    const target = make();
    expect(await target.accessToken()).toBe("a1");
    // Another tab signs out and in as someone else.
    const other = { idToken: jwt({ sub: "u2" }), profile: { sub: "u2", name: "rin" } };
    store({ ...other, signInId: "in2" });
    fetch.mockResolvedValueOnce(
      Response.json({ access_token: "b1", expires_in: 300, refresh_token: "r2" })
    );
    expect(await target.accessToken()).toBe("b1");
    local.removeItem(AUTH_STORAGE_KEY);
    expect(await target.accessToken()).toBeNull();
  });

  it("does not write a refresh over a sign-out or another sign-in made meanwhile", async () => {
    const answer = () =>
      Response.json({ access_token: "a1", expires_in: 300, refresh_token: "r1" });
    store({});
    fetch.mockImplementationOnce(async () => {
      local.removeItem(AUTH_STORAGE_KEY);
      return answer();
    });
    const target = make();
    expect(await target.accessToken()).toBeNull();
    expect(local.getItem(AUTH_STORAGE_KEY)).toBeNull();
    store({});
    fetch.mockImplementationOnce(async () => {
      store({ signInId: "in2" });
      return answer();
    });
    await expect(target.accessToken()).rejects.toThrow("another sign-in");
    expect(target.signInId()).toBe("in2");
  });

  it("forgets a sign-in Keycloak refuses, or one whose refresh token ran out", async () => {
    store({});
    fetch.mockResolvedValue(new Response(null, { status: 400 }));
    const target = make();
    expect(await target.accessToken()).toBeNull();
    expect(local.getItem(AUTH_STORAGE_KEY)).toBeNull();
    store({ refreshExpiresAt: now - 1 });
    expect(target.profile()).toBeNull();
    expect(await target.accessToken()).toBeNull();
  });

  it("keeps the sign-in through a server error or an incomplete answer", async () => {
    store({ refreshExpiresAt: null });
    const target = make();
    fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(target.accessToken()).rejects.toThrow("503");
    fetch.mockResolvedValueOnce(Response.json({ access_token: "a" }));
    await expect(target.accessToken()).rejects.toThrow("incomplete");
    expect(target.profile()?.sub).toBe("u1");
  });

  it("reads nothing from malformed or blocked storage", () => {
    local.setItem(AUTH_STORAGE_KEY, "{");
    expect(make().profile()).toBeNull();
    local.setItem(AUTH_STORAGE_KEY, JSON.stringify({ refreshToken: "r" }));
    expect(make().profile()).toBeNull();
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {}
    };
    const target = make({ local: blocked, session: null });
    expect(target.profile()).toBeNull();
    target.forget();
  });

  it("signs out at Keycloak with the ID token, or only here without one", () => {
    store({});
    const target = make();
    target.signOut(`${PAGE}#x`);
    expect(local.getItem(AUTH_STORAGE_KEY)).toBeNull();
    const url = new URL(go.mock.calls[0]?.[0] as string);
    expect(url.pathname).toBe("/realms/r/protocol/openid-connect/logout");
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe(PAGE);
    target.signOut(PAGE);
    expect(go).toHaveBeenCalledTimes(1);
  });
});
