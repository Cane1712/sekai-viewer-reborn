import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyAccount, type LocalData } from "#lib/local/local-data.js";
import { SYNC_FORMAT, toSyncDoc, type Entries, type SyncDoc } from "./sync-doc.js";
import {
  PUSH_DELAY_MS,
  REFRESH_AFTER_MS,
  SyncEngine,
  Unauthorized,
  accountApi,
  type EngineDeps,
  type Remote,
  type SyncApi,
  type SyncBase,
  type SyncStatus
} from "./sync.js";

const doc = (entries: Entries, id = "copy"): SyncDoc => toSyncDoc(id, entries);

let remote: Remote;
let local: Entries;
let signedIn: boolean;
let base: SyncBase | null;
let mark: number;
let saves: boolean;
let now: number;
let statuses: [SyncStatus, number | null][];
let timers: { run: () => void; ms: number }[];
let api: {
  get: ReturnType<typeof vi.fn<SyncApi["get"]>>;
  put: ReturnType<typeof vi.fn<SyncApi["put"]>>;
  remove: SyncApi["remove"];
};
const deleted = vi.fn();

const engine = (overrides: Partial<EngineDeps> = {}): SyncEngine =>
  new SyncEngine({
    api,
    side: {
      settingKeys: [],
      entries: () => local,
      readBase: async () => ({ base, mark: String(mark) }),
      apply: async (entries, next, from) => {
        if (from !== String(mark)) return { state: "stale", mark: from };
        local = { ...local, ...entries };
        if (!saves) return { state: "failed", mark: from };
        base = next;
        return { state: "saved", mark: String(++mark) };
      }
    },
    sub: "u1",
    signedIn: () => signedIn,
    signInId: () => "in1",
    onDeleted: deleted,
    token: async () => "tok",
    now: () => now,
    newId: () => "new",
    exclusive: (run) => run(),
    onStatus: (status, at) => statuses.push([status, at]),
    setTimer: (run, ms) => {
      const timer = { run, ms };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      timers = timers.filter((item) => item !== timer);
    },
    ...overrides
  });

beforeEach(() => {
  remote = { doc: null, revision: 0 };
  local = {};
  signedIn = true;
  deleted.mockClear();
  base = null;
  mark = 0;
  saves = true;
  now = 1000;
  statuses = [];
  timers = [];
  api = {
    get: vi.fn<SyncApi["get"]>(async () => remote),
    put: vi.fn<SyncApi["put"]>(async (_token, written, revision) => {
      if (revision !== remote.revision) return { ok: false };
      remote = { doc: written, revision: revision + 1 };
      return { ok: true };
    }),
    remove: async () => {}
  };
});

describe("SyncEngine.run", () => {
  it("joins a device's first sync with the account, then keeps the base", async () => {
    local = { oshi: { value: [1], updatedAt: 5 } };
    remote = { doc: doc({ oshi: { value: [2], updatedAt: 9 } }), revision: 3 };
    await engine().run();
    expect(local.oshi).toEqual({ value: [1, 2], updatedAt: 1000 });
    expect(api.put).toHaveBeenCalledWith(
      "tok",
      expect.objectContaining({ format: SYNC_FORMAT }),
      3,
      false
    );
    expect(remote.revision).toBe(4);
    expect(base).toEqual({ sub: "u1", doc: remote.doc, pending: null, signInId: "in1" });
    expect((remote.doc as SyncDoc).id).toBe("copy");
    expect(statuses).toEqual([
      ["syncing", null],
      ["synced", 1000]
    ]);
  });

  it("names the copy an account starts with", async () => {
    await engine().run();
    expect((remote.doc as SyncDoc).id).toBe("new");
    expect(base?.doc?.id).toBe("new");
  });

  it("only reads when a device that has synced has nothing to add", async () => {
    local = { oshi: { value: [1], updatedAt: 5 } };
    base = { sub: "u1", doc: doc(local), pending: null, signInId: "in1" };
    remote = { doc: doc({ oshi: { value: [3], updatedAt: 8 } }), revision: 2 };
    await engine().run();
    expect(local.oshi).toEqual({ value: [3], updatedAt: 8 });
    expect(api.put).not.toHaveBeenCalled();
    expect(base).toEqual({ sub: "u1", doc: remote.doc, pending: null, signInId: "in1" });
  });

  it("joins again instead of removing when the base is not of this account's copy", async () => {
    const stale = {
      sub: "u1",
      doc: doc({ oshi: { value: [1], updatedAt: 5 } }),
      pending: null,
      signInId: "in1"
    };
    const cases: [SyncBase | null, string][] = [
      // No base, another account's base, a base from before the account had one, a new copy at a
      // new sign-in.
      [null, "copy"],
      [{ ...stale, sub: "u2" }, "copy"],
      [{ ...stale, doc: null }, "copy"],
      [{ ...stale, signInId: "in0" }, "another"]
    ];
    for (const [saved, id] of cases) {
      base = saved;
      local = { oshi: { value: [1], updatedAt: 5 } };
      remote = { doc: doc({ oshi: { value: [], updatedAt: 8 } }, id), revision: 2 };
      await engine().run();
      expect(local.oshi?.value).toEqual([1]);
      expect((remote.doc as SyncDoc).keys.oshi?.value).toEqual([1]);
    }
  });

  it("still writes the account when nothing can be saved here", async () => {
    local = { oshi: { value: [1], updatedAt: 5 } };
    saves = false;
    await engine().run();
    expect((remote.doc as SyncDoc).keys.oshi?.value).toEqual([1]);
    expect(base).toBeNull();
    expect(statuses.at(-1)?.[0]).toBe("synced");
  });

  it("knows its own write again when the answer to it was lost", async () => {
    const cards = (...ids: number[]): Entries => ({
      favoriteCards: { value: ids, updatedAt: now }
    });
    base = { sub: "u1", doc: doc(cards(1)), pending: null, signInId: "in1" };
    remote = { doc: doc(cards(1)), revision: 1 };
    local = cards();
    api.put.mockImplementationOnce(async (_token, written) => {
      remote = { doc: written, revision: 2 };
      throw new Error("lost");
    });
    const target = engine();
    await target.run();
    expect(statuses.at(-1)?.[0]).toBe("failed");
    local = cards(1);
    await target.run();
    expect(local.favoriteCards?.value).toEqual([1]);
    expect((remote.doc as SyncDoc).keys.favoriteCards?.value).toEqual([1]);
  });

  it("starts over when another tab has written the base meanwhile", async () => {
    local = { oshi: { value: [1], updatedAt: 5 } };
    api.get.mockImplementationOnce(async () => {
      mark++;
      return remote;
    });
    await engine().run();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)?.[0]).toBe("synced");
  });

  it("touches nothing once another tab has signed out", async () => {
    remote = { doc: doc({ oshi: { value: [3], updatedAt: 8 } }), revision: 2 };
    api.get.mockImplementationOnce(async () => {
      signedIn = false;
      return remote;
    });
    await engine().run();
    expect(local).toEqual({});
    expect(base).toBeNull();
    expect(api.put).not.toHaveBeenCalled();
    expect(statuses.at(-1)).toEqual(["idle", null]);
  });

  it("does not send data back that was deleted from the account", async () => {
    local = { oshi: { value: [1], updatedAt: 5 } };
    base = { sub: "u1", doc: doc(local), pending: null, signInId: "in1" };
    await engine().run();
    expect(deleted).toHaveBeenCalledTimes(1);
    // Nor when the account has started another copy meanwhile.
    remote = { doc: doc({}, "another"), revision: 1 };
    await engine().run();
    expect(deleted).toHaveBeenCalledTimes(2);
    expect(api.put).not.toHaveBeenCalled();
    expect(local.oshi?.value).toEqual([1]);
  });

  it("starts the account's data anew for a sign-in after the deletion", async () => {
    const saved = { sub: "u1", doc: doc({}), pending: null, signInId: "in1" };
    // Signed in again since, never read a document, another account's base.
    const cases: SyncBase[] = [
      { ...saved, signInId: "in0" },
      { ...saved, doc: null },
      { ...saved, sub: "u2" }
    ];
    for (const each of cases) {
      base = each;
      remote = { doc: null, revision: 0 };
      local = { oshi: { value: [1], updatedAt: 5 } };
      await engine().run();
      expect((remote.doc as SyncDoc | null)?.id).toBe("new");
      expect((remote.doc as SyncDoc).keys.oshi?.value).toEqual([1]);
    }
    expect(deleted).not.toHaveBeenCalled();
  });

  it("leaves an account written by a later version alone", async () => {
    const later = { ...doc({}), version: 2 };
    remote = { doc: later, revision: 2 };
    local = { oshi: { value: [1], updatedAt: 5 } };
    await engine().run();
    expect(remote.doc).toBe(later);
    expect(api.put).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.[0]).toBe("failed");
  });

  it("reads again after a conflict, on top of what it already took", async () => {
    const start = { favoriteSongs: { value: [1, 2], updatedAt: 5 } };
    local = { favoriteSongs: { value: [1, 2, 3], updatedAt: 9 } };
    base = { sub: "u1", doc: doc(start), pending: null, signInId: "in1" };
    // Another device took 2 out; while this one writes, it adds 2 back and takes 1 out.
    remote = { doc: doc({ favoriteSongs: { value: [1], updatedAt: 6 } }), revision: 3 };
    api.put.mockImplementationOnce(async () => {
      remote = { doc: doc({ favoriteSongs: { value: [2], updatedAt: 7 } }), revision: 4 };
      return { ok: false };
    });
    await engine().run();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)?.[0]).toBe("synced");
    expect(new Set(local.favoriteSongs?.value as number[])).toEqual(new Set([2, 3]));
    expect((remote.doc as SyncDoc).keys.favoriteSongs?.value).toEqual(local.favoriteSongs?.value);
  });

  it("gives up after three conflicts", async () => {
    local = { oshi: { value: [1], updatedAt: 60 } };
    api.put.mockResolvedValue({ ok: false });
    await engine().run();
    expect(api.put).toHaveBeenCalledTimes(3);
    expect(statuses.at(-1)?.[0]).toBe("failed");
  });

  it("takes and keeps nothing once stopped, whatever it was waiting for", async () => {
    remote = { doc: doc({ oshi: { value: [3], updatedAt: 8 } }), revision: 2 };
    const reading = engine();
    api.get.mockImplementationOnce(async () => {
      reading.stop();
      return remote;
    });
    await reading.run();
    expect(local).toEqual({});
    const writing = engine();
    api.put.mockImplementationOnce(async () => {
      writing.stop();
      return { ok: true };
    });
    local = { oshi: { value: [1], updatedAt: 5 } };
    await writing.run();
    expect(base?.pending).not.toBeNull();
    expect(statuses.at(-1)).toEqual(["syncing", null]);
    const waiting = engine({
      exclusive: async (run) => {
        waiting.stop();
        await run();
      }
    });
    api.get.mockClear();
    await waiting.run();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("stays idle without a token and fails on errors", async () => {
    await engine({ token: async () => null }).run();
    expect(statuses.at(-1)).toEqual(["idle", null]);
    api.get.mockRejectedValue(new Error("offline"));
    await engine().run();
    expect(statuses.at(-1)).toEqual(["failed", null]);
  });

  it("runs once more when asked during a run, and not at all once stopped", async () => {
    const target = engine();
    const first = target.run();
    const second = target.run();
    expect(second).toBe(first);
    await first;
    expect(api.get).toHaveBeenCalledTimes(2);
    target.stop();
    await target.run();
    expect(api.get).toHaveBeenCalledTimes(2);
  });
});

describe("two devices on one account", () => {
  /** A device with its own data and base, syncing with the shared `remote`. */
  const device = () => {
    let data: Entries = {};
    let saved: SyncBase | null = null;
    let written = 0;
    const sync = engine({
      side: {
        settingKeys: [],
        entries: () => data,
        readBase: async () => ({ base: saved, mark: String(written) }),
        apply: async (entries, next) => {
          data = { ...data, ...entries };
          saved = next;
          return { state: "saved", mark: String(++written) };
        }
      },
      now: () => ++now
    });
    return {
      sync: () => sync.run(),
      set: (key: "favoriteCards" | "accounts", value: unknown) => {
        data = { ...data, [key]: { value, updatedAt: ++now } };
      },
      get: (key: "favoriteCards" | "accounts") => data[key]?.value
    };
  };
  const owned = (...ids: number[]) => ({ jp: { ...emptyAccount(), owned: ids } });

  it("keeps the cards each marked while offline, and follows removals", async () => {
    const phone = device();
    const desk = device();
    phone.set("accounts", owned(1, 2));
    await phone.sync();
    await desk.sync();
    phone.set("accounts", owned(1, 2, 3));
    desk.set("accounts", owned(2, 4));
    await desk.sync();
    await phone.sync();
    await desk.sync();
    expect(phone.get("accounts")).toEqual(desk.get("accounts"));
    const cards = (phone.get("accounts") as LocalData["accounts"]).jp?.owned ?? [];
    expect([...cards].sort()).toEqual([2, 3, 4]);
    desk.set("accounts", owned());
    await desk.sync();
    await phone.sync();
    expect((phone.get("accounts") as LocalData["accounts"]).jp?.owned).toEqual([]);
  });

  it("ends with the same data on both after any mix of changes and syncs", async () => {
    let seed = 7;
    const random = (limit: number): number => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    for (let round = 0; round < 40; round++) {
      remote = { doc: null, revision: 0 };
      const devices = [device(), device(), device()];
      for (const item of devices) await item.sync();
      const present = new Set<number>();
      for (let step = 0; step < 30; step++) {
        const item = devices[random(3)];
        const list = (item?.get("favoriteCards") ?? []) as number[];
        // Every added card is a new one, so only its own removal may take it away.
        const added = 1000 * round + step;
        const victim = list[random(list.length + 1)];
        if (random(3) === 0 && victim !== undefined) {
          item?.set(
            "favoriteCards",
            list.filter((id) => id !== victim)
          );
          present.delete(victim);
        } else if (random(2) === 0) {
          item?.set("favoriteCards", [...list, added]);
          present.add(added);
        } else await item?.sync();
      }
      for (const item of [...devices, ...devices]) await item.sync();
      for (const item of devices) {
        expect(item.get("favoriteCards") ?? []).toEqual(devices[0]?.get("favoriteCards") ?? []);
      }
      expect(new Set(devices[0]?.get("favoriteCards") as number[])).toEqual(present);
    }
  });
});

describe("SyncEngine timing", () => {
  it("writes a change after a quiet delay, restarting the wait on each change", async () => {
    const target = engine();
    target.changed();
    target.changed();
    expect(timers).toHaveLength(1);
    expect(timers[0]?.ms).toBe(PUSH_DELAY_MS);
    timers[0]?.run();
    await vi.waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
  });

  it("sends a waiting change with keepalive when the tab hides", async () => {
    const target = engine();
    target.hidden();
    expect(api.get).not.toHaveBeenCalled();
    target.changed();
    target.hidden();
    expect(timers).toHaveLength(0);
    await vi.waitFor(() => expect(api.get).toHaveBeenCalledWith("tok", true));
  });

  it("reads the account when the tab comes back after a while", async () => {
    const target = engine();
    await target.run();
    now += REFRESH_AFTER_MS - 1;
    target.visible();
    expect(api.get).toHaveBeenCalledTimes(1);
    now += 1;
    target.visible();
    await vi.waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  });

  it("ignores changes once stopped and drops a waiting one", () => {
    const target = engine();
    target.changed();
    target.stop();
    expect(timers).toHaveLength(0);
    target.changed();
    expect(timers).toHaveLength(0);
  });
});

describe("accountApi", () => {
  const fetch = vi.fn();
  const client = accountApi(fetch as unknown as typeof globalThis.fetch, "/api/account/data");

  beforeEach(() => fetch.mockReset());

  it("reads the document and its revision with the token", async () => {
    fetch.mockResolvedValue(Response.json({ data: { format: SYNC_FORMAT }, revision: 4 }));
    expect(await client.get("tok", false)).toEqual({ doc: { format: SYNC_FORMAT }, revision: 4 });
    const [path, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(path).toBe("/api/account/data");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    fetch.mockResolvedValue(Response.json({ data: null, revision: 0 }));
    expect(await client.get("tok", false)).toEqual({ doc: null, revision: 0 });
  });

  it("throws on a refused token, a failure or a malformed answer", async () => {
    fetch.mockResolvedValue(new Response(null, { status: 401 }));
    await expect(client.get("tok", false)).rejects.toBeInstanceOf(Unauthorized);
    fetch.mockResolvedValue(new Response(null, { status: 502 }));
    await expect(client.get("tok", false)).rejects.toThrow("502");
    fetch.mockResolvedValue(Response.json({ data: {}, revision: "1" }));
    await expect(client.get("tok", false)).rejects.toThrow("malformed");
    fetch.mockResolvedValue(Response.json(null));
    await expect(client.get("tok", false)).rejects.toThrow("malformed");
  });

  it("writes with the revision read, and reports a conflict", async () => {
    fetch.mockResolvedValue(Response.json({ revision: 5 }));
    const written = doc({});
    expect(await client.put("tok", written, 4, true)).toEqual({ ok: true });
    const init = fetch.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual({ data: written, revision: 4 });
    expect(init.keepalive).toBe(true);
    fetch.mockResolvedValue(new Response(null, { status: 409 }));
    expect(await client.put("tok", written, 4, false)).toEqual({ ok: false });
    fetch.mockResolvedValue(new Response(null, { status: 401 }));
    await expect(client.put("tok", written, 4, false)).rejects.toBeInstanceOf(Unauthorized);
    fetch.mockResolvedValue(new Response(null, { status: 413 }));
    await expect(client.put("tok", written, 4, false)).rejects.toThrow("413");
  });

  it("drops keepalive for a body too large to send with it", async () => {
    fetch.mockResolvedValue(Response.json({ revision: 1 }));
    const big = doc({ favoriteStories: { value: ["x".repeat(70_000)], updatedAt: 1 } });
    await client.put("tok", big, 0, true);
    expect((fetch.mock.calls[0]?.[1] as RequestInit).keepalive).toBe(false);
  });

  it("deletes the document with the token", async () => {
    fetch.mockResolvedValue(new Response(null, { status: 204 }));
    await client.remove("tok");
    const [path, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect([path, init.method]).toEqual(["/api/account/data", "DELETE"]);
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    fetch.mockResolvedValue(new Response(null, { status: 502 }));
    await expect(client.remove("tok")).rejects.toThrow("502");
  });
});
