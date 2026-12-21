import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultPrefs } from "#lib/prefs/prefs.js";
import { PUSH_TEXT_CACHE, PUSH_TEXT_URL } from "./push-message.js";
import {
  keyBytes,
  pushSettingsFor,
  pushSupported,
  PushSyncer,
  storePushText,
  syncPush,
  type PushDeps,
  type PushSettings
} from "./push.js";

const PUBLIC_KEY = "BAEC"; // bytes 4, 1, 2
const OTHER_KEY = "BAED";

const settings: PushSettings = {
  regions: ["jp"],
  switches: defaultPrefs.reminders,
  oshi: [21],
  liveReminders: ["1@2"],
  timeZone: "Asia/Tokyo"
};

type FakeSubscription = {
  endpoint: string;
  options: { applicationServerKey: ArrayBuffer | null };
  toJSON: () => unknown;
  unsubscribe: ReturnType<typeof vi.fn>;
};

const fakeSubscription = (key: string, endpoint = "https://push.test/1"): FakeSubscription => ({
  endpoint,
  options: { applicationServerKey: keyBytes(key).buffer },
  toJSON: () => ({ endpoint, keys: { p256dh: "p", auth: "a" } }),
  unsubscribe: vi.fn(async () => true)
});

const setup = (
  options: {
    current?: FakeSubscription | null;
    registered?: boolean;
    keyStatus?: number;
    key?: unknown;
    saveStatus?: number;
  } = {}
) => {
  const { current = null, registered = true, keyStatus = 200, key = PUBLIC_KEY } = options;
  let subscription = current;
  const pushManager = {
    getSubscription: vi.fn(async () => subscription),
    subscribe: vi.fn(async () => {
      subscription = fakeSubscription(PUBLIC_KEY, "https://push.test/new");
      return subscription;
    })
  };
  const registration = { pushManager } as unknown as ServiceWorkerRegistration;
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input) === "/api/push/key") {
      return new Response(JSON.stringify({ publicKey: key }), { status: keyStatus });
    }
    return new Response(null, { status: init?.method ? (options.saveStatus ?? 204) : 404 });
  });
  const deps: PushDeps = {
    fetch: fetch as unknown as typeof globalThis.fetch,
    ready: vi.fn(async () => registration),
    existing: vi.fn(async () => (registered ? registration : undefined))
  };
  const sent = (method: string) =>
    fetch.mock.calls
      .filter(([, init]) => init?.method === method)
      .map(([, init]) => JSON.parse(String(init?.body)));
  return { deps, pushManager, fetch, sent };
};

afterEach(() => {
  vi.useRealTimers();
});

describe("pushSupported", () => {
  it("needs notifications, service workers and push", () => {
    const scope = {
      Notification: class {},
      navigator: { serviceWorker: {} },
      PushManager: class {}
    } as unknown as typeof globalThis;
    expect(pushSupported(scope)).toBe(true);
    expect(
      pushSupported({ ...scope, PushManager: undefined } as unknown as typeof globalThis)
    ).toBe(false);
    expect(pushSupported({ ...scope, navigator: {} } as unknown as typeof globalThis)).toBe(false);
    expect(
      pushSupported({ ...scope, Notification: undefined } as unknown as typeof globalThis)
    ).toBe(false);
  });
});

describe("pushSettingsFor", () => {
  const input = {
    switches: defaultPrefs.reminders,
    regions: ["jp", "en"] as const,
    oshi: [21],
    liveReminders: ["1@2"],
    timeZone: "Asia/Tokyo"
  };

  it("copies the settings while a reminder is on", () => {
    expect(pushSettingsFor(input)).toEqual({ ...input, regions: ["jp", "en"] });
  });

  it("uses the device's zone when settings › Time has none", () => {
    expect(pushSettingsFor({ ...input, timeZone: undefined })?.timeZone).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone
    );
  });

  it("is null when every reminder is off", () => {
    const off = Object.fromEntries(Object.keys(input.switches).map((kind) => [kind, false]));
    expect(pushSettingsFor({ ...input, switches: off as typeof input.switches })).toBeNull();
  });
});

describe("keyBytes", () => {
  it("reads base64url without padding", () => {
    expect([...keyBytes("BAEC")]).toEqual([4, 1, 2]);
    expect([...keyBytes("-_8")]).toEqual([251, 255]);
  });
});

describe("syncPush", () => {
  it("subscribes and saves the settings", async () => {
    const { deps, pushManager, sent } = setup();
    await expect(syncPush(settings, deps)).resolves.toBe("saved");
    expect(pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(PUBLIC_KEY)
    });
    expect(sent("PUT")).toEqual([
      {
        subscription: { endpoint: "https://push.test/new", keys: { p256dh: "p", auth: "a" } },
        settings
      }
    ]);
  });

  it("keeps a subscription made for the same key", async () => {
    const current = fakeSubscription(PUBLIC_KEY);
    const { deps, pushManager, sent } = setup({ current });
    await syncPush(settings, deps);
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(sent("PUT")[0].subscription.endpoint).toBe("https://push.test/1");
  });

  it("subscribes again when the server's key changed", async () => {
    const current = fakeSubscription(OTHER_KEY);
    const { deps, pushManager } = setup({ current });
    await syncPush(settings, deps);
    expect(current.unsubscribe).toHaveBeenCalled();
    expect(pushManager.subscribe).toHaveBeenCalled();
  });

  it("fails without a key", async () => {
    await expect(syncPush(settings, setup({ keyStatus: 503 }).deps)).rejects.toThrow("503");
    await expect(syncPush(settings, setup({ key: "" }).deps)).rejects.toThrow("missing");
  });

  it("fails when the server refuses the settings", async () => {
    await expect(syncPush(settings, setup({ saveStatus: 502 }).deps)).rejects.toThrow("502");
  });

  it("removes the subscription when every reminder is off", async () => {
    const current = fakeSubscription(PUBLIC_KEY);
    const { deps, sent } = setup({ current });
    await expect(syncPush(null, deps)).resolves.toBe("removed");
    expect(sent("DELETE")).toEqual([{ endpoint: "https://push.test/1" }]);
    expect(current.unsubscribe).toHaveBeenCalled();
  });

  it("does nothing to remove without a subscription", async () => {
    const { deps, fetch } = setup({ registered: false });
    await expect(syncPush(null, deps)).resolves.toBe("none");
    expect(fetch).not.toHaveBeenCalled();
    await expect(syncPush(null, setup().deps)).resolves.toBe("none");
  });
});

describe("storePushText", () => {
  it("keeps the strings the language has", async () => {
    const put = vi.fn(async () => undefined);
    const storage = { open: vi.fn(async () => ({ put })) } as unknown as CacheStorage;
    await storePushText(
      (key) => (key === "reminders.live.title" ? "バーチャルライブ" : key),
      storage
    );
    expect(storage.open).toHaveBeenCalledWith(PUSH_TEXT_CACHE);
    const [url, response] = put.mock.calls[0] as unknown as [string, Response];
    expect(url).toBe(PUSH_TEXT_URL);
    expect(await response.json()).toEqual({ "reminders.live.title": "バーチャルライブ" });
  });
});

describe("PushSyncer", () => {
  it("sends the last settings once they stay put, and the same ones once", async () => {
    vi.useFakeTimers();
    const { deps, sent } = setup();
    const results: boolean[] = [];
    const syncer = new PushSyncer(deps, (ok) => results.push(ok), 100);
    syncer.request({ ...settings, oshi: [1] });
    syncer.request(settings);
    await vi.advanceTimersByTimeAsync(100);
    await syncer.settled();
    syncer.request(settings);
    await vi.advanceTimersByTimeAsync(100);
    await syncer.settled();
    expect(sent("PUT").map((body) => body.settings.oshi)).toEqual([[21]]);
    expect(results).toEqual([true]);
  });

  it("reports a failure and tries the same settings again later", async () => {
    vi.useFakeTimers();
    const failing = setup({ saveStatus: 502 });
    const results: boolean[] = [];
    const syncer = new PushSyncer(failing.deps, (ok) => results.push(ok), 10);
    syncer.request(settings);
    await vi.advanceTimersByTimeAsync(10);
    await syncer.settled();
    syncer.request(settings);
    await vi.advanceTimersByTimeAsync(10);
    await syncer.settled();
    expect(results).toEqual([false, false]);
    expect(failing.sent("PUT")).toHaveLength(2);
  });

  it("sends nothing once stopped", async () => {
    vi.useFakeTimers();
    const { deps, fetch } = setup();
    const syncer = new PushSyncer(deps, () => undefined, 10);
    syncer.request(settings);
    syncer.stop();
    await vi.advanceTimersByTimeAsync(50);
    expect(fetch).not.toHaveBeenCalled();
  });
});
