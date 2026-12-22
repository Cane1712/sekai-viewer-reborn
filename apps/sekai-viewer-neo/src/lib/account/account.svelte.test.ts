// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jwt } from "#lib/test/jwt.js";
import { emptyLocalData, type LocalData } from "#lib/local/local-data.js";
import { SETTINGS_STAMP_STORAGE_KEY } from "#lib/prefs/prefs.js";
import { ANSWER_STORAGE_KEY, AUTH_STORAGE_KEY, PENDING_STORAGE_KEY } from "./session.js";
import { SETTINGS_KEY, SYNC_FORMAT, toSyncDoc } from "./sync-doc.js";

const env = vi.hoisted(() => ({
  issuer: "https://auth.test/realms/r",
  client: "neo"
}));
const fake = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const store = {
    data: {} as LocalData,
    stamps: {} as Record<string, number>,
    stampOf: (key: string) => store.stamps[key] ?? 0,
    base: null as unknown,
    readSyncBase: vi.fn(async () => ({ base: store.base, mark: null })),
    applySynced: vi.fn(
      async (values: Record<string, { value: unknown; updatedAt: number }>, base: unknown) => {
        for (const [key, { value, updatedAt }] of Object.entries(values)) {
          (store.data as Record<string, unknown>)[key] = value;
          store.stamps[key] = updatedAt;
        }
        store.base = base;
        return { state: "saved", mark: null };
      }
    ),
    onChange: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    whenLoaded: (run: () => void) => run(),
    emit: () => {
      for (const listener of listeners) listener();
    }
  };
  return { store, prefsLoad: vi.fn(), prefsListeners: new Set<() => void>() };
});

vi.mock("$app/env", () => ({ browser: true, dev: false }));
vi.mock("$app/env/public", () => ({
  get PUBLIC_OIDC_ISSUER_URL() {
    return env.issuer;
  },
  get PUBLIC_OIDC_CLIENT_ID() {
    return env.client;
  }
}));
vi.mock("#lib/local/local-store.svelte.js", () => ({ local: fake.store }));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({
  prefs: {
    load: fake.prefsLoad,
    onSyncedChange: (listener: () => void) => {
      fake.prefsListeners.add(listener);
      return () => fake.prefsListeners.delete(listener);
    }
  }
}));

const fresh = async () => {
  vi.resetModules();
  return import("./account.svelte.js");
};

const signedIn = (): void =>
  localStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({
      refreshToken: "r",
      refreshExpiresAt: null,
      idToken: jwt({ sub: "u1" }),
      profile: { sub: "u1", name: "miku" },
      signInId: "in1"
    })
  );

let fetch: ReturnType<typeof vi.fn>;
let accountDoc: { data: unknown; revision: number };
let deleteStatus: number;

beforeEach(() => {
  env.issuer = "https://auth.test/realms/r";
  env.client = "neo";
  localStorage.clear();
  sessionStorage.clear();
  fake.store.data = emptyLocalData();
  fake.store.stamps = {};
  fake.store.base = null;
  fake.store.applySynced.mockClear();
  fake.prefsLoad.mockClear();
  fake.prefsListeners.clear();
  accountDoc = { data: null, revision: 0 };
  deleteStatus = 204;
  fetch = vi.fn(async (input: string, init?: RequestInit) => {
    if (input.endsWith("/token")) {
      return Response.json({ access_token: "a", expires_in: 300, refresh_token: "r2" });
    }
    if (init?.method === "DELETE") {
      accountDoc = { data: null, revision: 0 };
      return new Response(null, { status: deleteStatus });
    }
    if (init?.method === "PUT") {
      const body = JSON.parse(init.body as string) as { data: unknown; revision: number };
      accountDoc = { data: body.data, revision: body.revision + 1 };
      return Response.json({ revision: accountDoc.revision });
    }
    return Response.json(accountDoc);
  });
  vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("deviceSide", () => {
  it("gives the local data with stamps and the synced settings", async () => {
    const { deviceSide } = await fresh();
    fake.store.data.oshi = [3];
    fake.store.stamps.oshi = 40;
    localStorage.setItem("neo_clock", "24h");
    localStorage.setItem("neo_theme", "dark");
    localStorage.setItem(SETTINGS_STAMP_STORAGE_KEY, "55");
    const entries = deviceSide.entries();
    expect(entries.oshi).toEqual({ value: [3], updatedAt: 40 });
    expect(entries.compare).toEqual({ value: [], updatedAt: 0 });
    expect(entries[SETTINGS_KEY]).toEqual({ value: { neo_clock: "24h" }, updatedAt: 55 });
    localStorage.setItem(SETTINGS_STAMP_STORAGE_KEY, "x");
    expect(deviceSide.entries()[SETTINGS_KEY]?.updatedAt).toBe(0);
  });

  it("takes the account's values and settings, then reloads the settings", async () => {
    const { deviceSide } = await fresh();
    localStorage.setItem("neo_date_format", "iso");
    const base = { sub: "u1", doc: toSyncDoc("copy", {}), pending: null, signInId: "in1" };
    const saved = await deviceSide.apply(
      {
        favoriteSongs: { value: [9], updatedAt: 70 },
        [SETTINGS_KEY]: { value: { neo_clock: "12h" }, updatedAt: 71 }
      },
      base,
      "m"
    );
    expect(saved.state).toBe("saved");
    expect(fake.store.applySynced).toHaveBeenCalledWith(
      { favoriteSongs: { value: [9], updatedAt: 70 } },
      base,
      "m"
    );
    expect((await deviceSide.readBase()).base).toBe(base);
    expect(localStorage.getItem("neo_clock")).toBe("12h");
    expect(localStorage.getItem("neo_date_format")).toBeNull();
    expect(localStorage.getItem(SETTINGS_STAMP_STORAGE_KEY)).toBe("71");
    expect(fake.prefsLoad).toHaveBeenCalledTimes(1);
    await deviceSide.apply({}, base, "m");
    expect(fake.prefsLoad).toHaveBeenCalledTimes(1);
  });
});

describe("account", () => {
  it("is off without the realm or the client", async () => {
    env.client = "";
    const { account } = await fresh();
    expect(account.enabled).toBe(false);
    await account.start();
    expect(fetch).not.toHaveBeenCalled();
    account.signIn();
    account.openPasskeys();
    account.signOut();
    account.forget();
  });

  it("syncs a stored sign-in once the data is read", async () => {
    signedIn();
    fake.store.data.oshi = [1];
    fake.store.stamps.oshi = 10;
    const { account } = await fresh();
    await account.start();
    expect(account.profile).toEqual({ sub: "u1", name: "miku" });
    await vi.waitFor(() => expect(account.status).toBe("synced"));
    expect(account.syncedAt).not.toBeNull();
    expect(accountDoc.revision).toBe(1);
    expect((accountDoc.data as { format: string }).format).toBe(SYNC_FORMAT);
    expect(fake.store.base).toMatchObject({ sub: "u1", doc: accountDoc.data, pending: null });
  });

  it("offers /admin to who has the role, until they sign out", async () => {
    const others = fetch as unknown as typeof globalThis.fetch;
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) =>
      input.endsWith("/token")
        ? Response.json({
            access_token: jwt({ sub: "u1", realm_access: { roles: ["x", "neo-admin"] } }),
            expires_in: 300,
            refresh_token: "r2"
          })
        : others(input, init)
    );
    signedIn();
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() => expect(account.admin).toBe(true));
    account.forget();
    expect(account.admin).toBe(false);
  });

  it("reads the support of who signs in and forgets it with the sign-in", async () => {
    const until = new Date(Date.now() + 60_000).toISOString();
    const entitlements = { level: 2, until, adFree: { until }, sources: ["kofi"] };
    const others = fetch as unknown as typeof globalThis.fetch;
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) =>
      input === "/api/account/entitlements" ? Response.json(entitlements) : others(input, init)
    );
    signedIn();
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() =>
      expect(JSON.parse(localStorage.getItem("neo_entitlements") ?? "null")).toEqual({
        sub: "u1",
        ...entitlements
      })
    );
    account.forget();
    expect(localStorage.getItem("neo_entitlements")).toBeNull();
  });

  it("asks for the support after a sync while it could not be read", async () => {
    signedIn();
    const { account } = await fresh();
    const asked = () =>
      fetch.mock.calls.filter(([url]) => String(url).endsWith("/entitlements")).length;
    await account.start();
    await vi.waitFor(() => expect(account.status).toBe("synced"));
    await vi.waitFor(() => expect(asked()).toBeGreaterThan(0));
    const before = asked();
    account.syncNow();
    await vi.waitFor(() => expect(asked()).toBeGreaterThan(before));
  });

  it("drops the support an ended sign-in left behind", async () => {
    localStorage.setItem("neo_entitlements", "{}");
    const { account } = await fresh();
    await account.start();
    expect(localStorage.getItem("neo_entitlements")).toBeNull();
  });

  it("waits for a sync in another tab", async () => {
    signedIn();
    const request = vi.fn((_name: string, _options: LockOptions, run: () => Promise<void>) =>
      run()
    );
    vi.stubGlobal("navigator", { locks: { request } });
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() => expect(account.status).toBe("synced"));
    expect(request).toHaveBeenCalledWith(
      "neo_sync",
      { signal: expect.any(AbortSignal) },
      expect.any(Function)
    );
  });

  it("writes this tab's changes after a pause", async () => {
    vi.useFakeTimers();
    signedIn();
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() => expect(account.status).toBe("synced"));
    fetch.mockClear();
    fake.store.data.oshi = [5];
    fake.store.stamps.oshi = Date.now() + 1;
    fake.store.emit();
    for (const listener of fake.prefsListeners) listener();
    await vi.advanceTimersByTimeAsync(2000);
    await vi.waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/account/data",
        expect.objectContaining({ method: "PUT" })
      )
    );
  });

  it("finishes a sign-in Keycloak has answered", async () => {
    sessionStorage.setItem(
      PENDING_STORAGE_KEY,
      JSON.stringify({ state: "s", nonce: "n", verifier: "v" })
    );
    sessionStorage.setItem(ANSWER_STORAGE_KEY, "http://localhost:3000/me#state=s&code=c");
    fetch.mockImplementationOnce(async () =>
      Response.json({
        access_token: "a",
        expires_in: 300,
        refresh_token: "r",
        id_token: jwt({ sub: "u2", preferred_username: "rin", nonce: "n" })
      })
    );
    const { account } = await fresh();
    await account.start();
    expect(account.profile?.name).toBe("rin");
    expect(account.signInFailed).toBe(false);
    expect(sessionStorage.getItem(ANSWER_STORAGE_KEY)).toBeNull();
  });

  it("notes a sign-in that came back without one", async () => {
    sessionStorage.setItem(
      PENDING_STORAGE_KEY,
      JSON.stringify({ state: "s", nonce: "n", verifier: "v" })
    );
    sessionStorage.setItem(
      ANSWER_STORAGE_KEY,
      "http://localhost:3000/#error=access_denied&state=s"
    );
    const { account } = await fresh();
    await account.start();
    expect(account.signInFailed).toBe(true);
    expect(account.profile).toBeNull();
  });

  it("follows a sign-out in another tab and forgets on request", async () => {
    signedIn();
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() => expect(account.status).toBe("synced"));
    localStorage.removeItem(AUTH_STORAGE_KEY);
    window.dispatchEvent(new StorageEvent("storage", { key: AUTH_STORAGE_KEY }));
    expect(account.profile).toBeNull();
    expect(account.status).toBe("idle");
    signedIn();
    window.dispatchEvent(new StorageEvent("storage", { key: AUTH_STORAGE_KEY }));
    expect(account.profile?.sub).toBe("u1");
    account.forget();
    expect(account.profile).toBeNull();
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it("drops the sign-in when Keycloak refuses its refresh token", async () => {
    signedIn();
    fetch.mockImplementationOnce(async () => new Response(null, { status: 400 }));
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() => expect(account.profile).toBeNull());
    expect(account.status).toBe("idle");
  });

  it("syncs again when asked and when the tab comes back", async () => {
    signedIn();
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() => expect(account.status).toBe("synced"));
    const reads = (): number =>
      fetch.mock.calls.filter(([url, init]) => url === "/api/account/data" && !init?.method).length;
    account.syncNow();
    await vi.waitFor(() => expect(reads()).toBe(2));
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(reads()).toBe(2);
  });

  it("deletes the account's data and signs out, keeping this device's", async () => {
    signedIn();
    fake.store.data.oshi = [1];
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() => expect(account.status).toBe("synced"));
    const assign = vi.fn();
    vi.stubGlobal("location", { href: "https://neo.test/me", assign });
    deleteStatus = 502;
    await account.deleteSynced();
    expect(account.deletion).toBe("failed");
    expect(account.profile?.sub).toBe("u1");
    deleteStatus = 204;
    const deleting = account.deleteSynced();
    expect(account.deletion).toBe("busy");
    await account.deleteSynced();
    await deleting;
    const deletions = fetch.mock.calls.filter(([, init]) => init?.method === "DELETE");
    expect(deletions).toHaveLength(2);
    expect(account.deletion).toBe("idle");
    expect(account.profile).toBeNull();
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(assign).toHaveBeenCalledWith(expect.stringContaining("/logout?"));
    expect(accountDoc.data).toBeNull();
    expect(fake.store.data.oshi).toEqual([1]);
    await account.deleteSynced();
    expect(account.deletion).toBe("failed");
  });

  it("says that nothing was deleted when the sign-in had run out", async () => {
    signedIn();
    accountDoc = { data: null, revision: 0 };
    const { account } = await fresh();
    fetch.mockImplementation(async () => new Response(null, { status: 503 }));
    await account.start();
    await vi.waitFor(() => expect(account.status).toBe("failed"));
    fetch.mockImplementation(async () => new Response(null, { status: 400 }));
    await account.deleteSynced();
    expect(account.profile).toBeNull();
    expect(account.deletion).toBe("failed");
    expect(fetch.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
  });

  it("deletes nothing when another tab signed in as someone else meanwhile", async () => {
    signedIn();
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() => expect(account.status).toBe("synced"));
    const request = async (_name: string, _options: unknown, run: () => Promise<void>) => {
      const stored = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? "{}");
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ ...stored, signInId: "in2" }));
      await run();
    };
    vi.stubGlobal("navigator", { locks: { request } });
    await account.deleteSynced();
    expect(account.deletion).toBe("failed");
    expect(fetch.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
  });

  it("signs out when the data was deleted on another device", async () => {
    signedIn();
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() => expect(account.status).toBe("synced"));
    accountDoc = { data: null, revision: 0 };
    account.syncNow();
    await vi.waitFor(() => expect(account.profile).toBeNull());
    expect(account.status).toBe("idle");
    expect(accountDoc.data).toBeNull();
  });

  it("starts only once", async () => {
    const { account } = await fresh();
    const started = account.start();
    expect(account.start()).toBe(started);
    await started;
    expect(account.profile).toBeNull();
  });
});
