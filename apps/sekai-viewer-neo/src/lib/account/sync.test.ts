import { beforeEach, describe, expect, it, vi } from "vitest";
import { SYNC_FORMAT, toSyncDoc, type Entries } from "./sync-doc.js";
import {
  PUSH_DELAY_MS,
  REFRESH_AFTER_MS,
  SyncEngine,
  Unauthorized,
  accountApi,
  type EngineDeps,
  type Remote,
  type SyncApi,
  type SyncStatus
} from "./sync.js";

const doc = (entries: Entries): unknown => toSyncDoc(entries);

let remote: Remote;
let local: Entries;
let linked: string | null;
let now: number;
let statuses: [SyncStatus, number | null][];
let timers: { run: () => void; ms: number }[];
let api: {
  get: ReturnType<typeof vi.fn<SyncApi["get"]>>;
  put: ReturnType<typeof vi.fn<SyncApi["put"]>>;
};

const engine = (overrides: Partial<EngineDeps> = {}): SyncEngine =>
  new SyncEngine({
    api,
    side: {
      settingKeys: [],
      entries: () => local,
      apply: (entries) => {
        local = { ...local, ...entries };
      }
    },
    linked: { read: () => linked, write: (sub) => void (linked = sub) },
    sub: "u1",
    token: async () => "tok",
    now: () => now,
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
  linked = null;
  now = 1000;
  statuses = [];
  timers = [];
  api = {
    get: vi.fn<SyncApi["get"]>(async () => remote),
    put: vi.fn<SyncApi["put"]>(async (_token, written, revision) => {
      if (revision !== remote.revision) return { ok: false };
      remote = { doc: written, revision: revision + 1 };
      return { ok: true };
    })
  };
});

describe("SyncEngine.run", () => {
  it("joins a device's first sync with the account, then records the link", async () => {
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
    expect(linked).toBe("u1");
    expect(statuses).toEqual([
      ["syncing", null],
      ["synced", 1000]
    ]);
  });

  it("only reads when a linked device is not ahead", async () => {
    linked = "u1";
    local = { oshi: { value: [1], updatedAt: 5 } };
    remote = { doc: doc({ oshi: { value: [3], updatedAt: 8 } }), revision: 2 };
    await engine().run();
    expect(local.oshi).toEqual({ value: [3], updatedAt: 8 });
    expect(api.put).not.toHaveBeenCalled();
  });

  it("reads again after a conflict, and gives up after three", async () => {
    linked = "u1";
    local = { oshi: { value: [1], updatedAt: 50 } };
    api.put.mockResolvedValueOnce({ ok: false });
    await engine().run();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)?.[0]).toBe("synced");
    api.put.mockResolvedValue({ ok: false });
    local = { oshi: { value: [1], updatedAt: 60 } };
    await engine().run();
    expect(statuses.at(-1)?.[0]).toBe("failed");
  });

  it("stays idle without a token and fails on errors", async () => {
    await engine({ token: async () => null }).run();
    expect(statuses.at(-1)).toEqual(["idle", null]);
    api.get.mockRejectedValue(new Error("offline"));
    await engine().run();
    expect(statuses.at(-1)).toEqual(["failed", null]);
  });

  it("runs once more when asked during a run, and not at all once stopped", async () => {
    linked = "u1";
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
    linked = "u1";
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
    const written = toSyncDoc({});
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
    const big = toSyncDoc({ favoriteStories: { value: ["x".repeat(70_000)], updatedAt: 1 } });
    await client.put("tok", big, 0, true);
    expect((fetch.mock.calls[0]?.[1] as RequestInit).keepalive).toBe(false);
  });
});
