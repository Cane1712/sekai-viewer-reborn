// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NeoText } from "#lib/i18n/runtime.js";
import { defaultPrefs, type Prefs } from "#lib/prefs/prefs.js";
import type { Schedule } from "./reminders.js";
import { startReminders } from "./scheduler.js";

const state = vi.hoisted(() => ({
  prefs: { current: {} as Prefs },
  local: {
    loaded: true,
    data: { oshi: [] as number[], reminders: [] as string[] }
  },
  openHref: vi.fn<(href: string) => boolean>(),
  navigate: vi.fn()
}));

vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: state.prefs }));
vi.mock("#lib/local/local-store.svelte.js", () => ({ local: state.local }));
vi.mock("#lib/layers/controller.js", () => ({ openHref: state.openHref }));
vi.mock("#lib/navigate.js", () => ({ navigate: state.navigate }));
vi.mock("#lib/prefs/view-url.js", () => ({ viewHref: (href: string) => href }));

const SHOWN_KEY = "neo_reminders_shown";
const MIN = 60_000;
// 2026-12-16 00:05 in the device's zone, five minutes after that day's midnight.
const NOW = new Date(2026, 11, 16, 0, 5).getTime();

const text: NeoText = {
  t: ((key: string) => key) as NeoText["t"],
  f: ((key: string, values?: Record<string, unknown>) =>
    `${key}|${JSON.stringify(values ?? {})}`) as NeoText["f"],
  locale: "en"
};

class FakeNotification {
  static permission: NotificationPermission = "granted";
  static shown: FakeNotification[] = [];
  onclick: (() => void) | null = null;
  close = vi.fn();
  constructor(
    readonly title: string,
    readonly options: NotificationOptions
  ) {
    FakeNotification.shown.push(this);
  }
}

const schedule = (overrides: Partial<Schedule> = {}): Schedule => ({
  region: "jp",
  at: NOW,
  events: [{ id: 231, name: "Next event", startAt: NOW - MIN, endAt: NOW + 7 * 24 * 60 * MIN }],
  cards: [],
  lives: [],
  birthdays: [],
  ...overrides
});

const reply = (body: unknown, ok = true, status = 200): Response =>
  ({ ok, status, json: () => Promise.resolve(body) }) as unknown as Response;

const fetchMock = vi.fn();
let visibility: DocumentVisibilityState = "visible";
const stops: (() => void)[] = [];

const start = (): (() => void) => {
  const stop = startReminders(() => text);
  stops.push(stop);
  return stop;
};
const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i += 1) await vi.advanceTimersByTimeAsync(0);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  localStorage.clear();
  state.prefs.current = structuredClone(defaultPrefs) as Prefs;
  state.local.loaded = true;
  state.local.data.oshi = [];
  state.local.data.reminders = [];
  state.openHref.mockReset();
  state.navigate.mockReset();
  FakeNotification.permission = "granted";
  FakeNotification.shown = [];
  fetchMock.mockReset().mockResolvedValue(reply(schedule()));
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("Notification", FakeNotification);
});

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  Reflect.deleteProperty(navigator, "locks");
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("when nothing is shown", () => {
  it("asks for nothing without permission, switches, loaded data or Notification", async () => {
    FakeNotification.permission = "denied";
    start();
    await flush();
    FakeNotification.permission = "granted";

    state.prefs.current.reminders = {
      eventStart: false,
      eventEnd: false,
      birthday: false,
      oshiCard: false,
      live: false
    };
    await vi.advanceTimersByTimeAsync(20_000);
    state.prefs.current.reminders = defaultPrefs.reminders;

    state.local.loaded = false;
    await vi.advanceTimersByTimeAsync(20_000);
    state.local.loaded = true;

    vi.stubGlobal("Notification", undefined);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips a reminder whose time is further back than the grace", async () => {
    fetchMock.mockResolvedValue(
      reply(
        schedule({
          events: [{ id: 1, name: "Old", startAt: NOW - 20 * MIN, endAt: NOW + 7 * 24 * 60 * MIN }]
        })
      )
    );
    start();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeNotification.shown).toHaveLength(0);
  });
});

describe("showing a reminder", () => {
  it("shows an event start once, tagged with its key, and remembers it", async () => {
    start();
    await flush();
    expect(fetchMock).toHaveBeenCalledWith("/api/schedule/jp", {
      headers: { accept: "application/json" }
    });
    expect(FakeNotification.shown).toHaveLength(1);
    const [note] = FakeNotification.shown;
    expect(note?.title).toBe("reminders.eventStart.title");
    expect(note?.options).toEqual({
      body: 'reminders.eventStart.body|{"name":"Next event","server":"JP"}',
      tag: "event-start:jp:231",
      icon: "/favicon.svg"
    });
    expect(JSON.parse(localStorage.getItem(SHOWN_KEY) ?? "{}")).toEqual({
      "event-start:jp:231": NOW
    });

    // Later ticks, and a second tab, do not show it again.
    await vi.advanceTimersByTimeAsync(20_000 * 3);
    start();
    await flush();
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("forgets shown keys older than their time to live", async () => {
    localStorage.setItem(
      SHOWN_KEY,
      JSON.stringify({ "event-start:jp:231": NOW - 61 * 86_400_000, junk: "x" })
    );
    start();
    await flush();
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("starts over from nothing shown when the stored keys are unreadable", async () => {
    localStorage.setItem(SHOWN_KEY, "{broken");
    start();
    await flush();
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("still shows when storage cannot keep the shown keys", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    start();
    await flush();
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("claims the key under a Web Lock where the browser has them", async () => {
    const request = vi.fn(async (_name: string, callback: () => unknown) => callback());
    Object.defineProperty(navigator, "locks", { configurable: true, value: { request } });
    start();
    await flush();
    expect(request).toHaveBeenCalledWith("neo-reminders", expect.any(Function));
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("words each kind of reminder", async () => {
    state.prefs.current.reminders = {
      eventStart: false,
      eventEnd: true,
      birthday: true,
      oshiCard: true,
      live: true
    };
    state.local.data.oshi = [1];
    state.local.data.reminders = [`300@${NOW - MIN}`, `301@${NOW - 2 * MIN}`];
    fetchMock.mockResolvedValue(
      reply(
        schedule({
          events: [{ id: 5, name: "Ending", startAt: null, endAt: NOW + 59 * MIN }],
          cards: [
            {
              id: 9,
              prefix: "New card",
              characterId: 1,
              rarity: "rarity_4",
              attr: "cute",
              assetBundleName: null,
              releaseAt: NOW - 3 * MIN
            }
          ],
          lives: [{ id: 300, name: "Live show", shows: [NOW - MIN] }],
          birthdays: [{ characterId: 1, month: 12, day: 16 }]
        })
      )
    );
    start();
    await flush();
    const byTag = Object.fromEntries(
      FakeNotification.shown.map((n) => [n.options.tag, [n.title, n.options.body]])
    );
    expect(byTag).toEqual({
      "event-end:jp:5": [
        "reminders.eventEnd.title",
        'reminders.eventEnd.body|{"name":"Ending","server":"JP"}'
      ],
      "birthday:1:2026": [
        'reminders.birthday.title|{"name":"character.1"}',
        'reminders.birthday.body|{"name":"character.1"}'
      ],
      "oshi-card:jp:9": [
        'reminders.oshiCard.title|{"name":"character.1"}',
        'reminders.oshiCard.body|{"card":"New card","server":"JP"}'
      ],
      [`live:300@${NOW - MIN}`]: ["reminders.live.title", "Live show"],
      [`live:301@${NOW - 2 * MIN}`]: ["reminders.live.title", "reminders.live.bodyUnnamed"]
    });
  });

  it("opens the reminder's page in a layer when clicked, or navigates to it", async () => {
    const focus = vi.spyOn(window, "focus").mockImplementation(() => {});
    start();
    await flush();
    const [note] = FakeNotification.shown;
    state.openHref.mockReturnValueOnce(true);
    note?.onclick?.();
    expect(focus).toHaveBeenCalled();
    expect(note?.close).toHaveBeenCalled();
    expect(state.openHref).toHaveBeenCalledWith("/event/jp/231");
    expect(state.navigate).not.toHaveBeenCalled();
    state.openHref.mockReturnValueOnce(false);
    note?.onclick?.();
    expect(state.navigate).toHaveBeenCalledWith("/event/jp/231");
  });
});

describe("the schedule", () => {
  it("is fetched once and used for half an hour, then fetched again", async () => {
    start();
    await flush();
    await vi.advanceTimersByTimeAsync(29 * MIN);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2 * MIN);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("is fetched for each server the reminders cover", async () => {
    state.prefs.current.reminderRegions = ["jp", "en"];
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        reply(
          schedule({
            region: url.endsWith("/en") ? "en" : "jp",
            events: [
              {
                id: url.endsWith("/en") ? 2 : 1,
                name: "E",
                startAt: NOW - MIN,
                endAt: null
              }
            ]
          })
        )
      )
    );
    start();
    await flush();
    expect(fetchMock.mock.calls.map((call) => call[0]).sort()).toEqual([
      "/api/schedule/en",
      "/api/schedule/jp"
    ]);
    expect(FakeNotification.shown.map((n) => n.options.tag).sort()).toEqual([
      "event-start:en:2",
      "event-start:jp:1"
    ]);
  });

  it("is tried again after five minutes when it could not be fetched", async () => {
    fetchMock.mockResolvedValueOnce(reply(null, false, 503));
    start();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeNotification.shown).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(4 * MIN);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2 * MIN);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("keeps the stale schedule in use when a refresh fails", async () => {
    fetchMock.mockResolvedValueOnce(reply(schedule({ events: [] })));
    start();
    await flush();
    fetchMock.mockRejectedValue(new Error("offline"));
    await vi.advanceTimersByTimeAsync(31 * MIN);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // No crash and no double fetch while backing off.
    await vi.advanceTimersByTimeAsync(2 * MIN);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("is not fetched twice while a fetch is under way", async () => {
    let finish: (value: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => (finish = resolve)));
    start();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    finish(reply(schedule()));
    await flush();
    expect(FakeNotification.shown).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("running", () => {
  it("looks again when the tab becomes visible, not while it is hidden", async () => {
    state.prefs.current.reminders = { ...defaultPrefs.reminders, eventStart: false };
    fetchMock.mockResolvedValue(reply(schedule({ events: [] })));
    start();
    await flush();
    const ticks = (): number => fetchMock.mock.calls.length;
    expect(ticks()).toBe(1);

    // A tick fetches only a stale schedule, so make the cached one stale.
    vi.setSystemTime(NOW + 31 * MIN);
    visibility = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(ticks()).toBe(1);
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(ticks()).toBe(2);
  });

  it("stops when asked", async () => {
    const stop = start();
    await flush();
    stop();
    expect(vi.getTimerCount()).toBe(0);
    vi.setSystemTime(NOW + 31 * MIN);
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
