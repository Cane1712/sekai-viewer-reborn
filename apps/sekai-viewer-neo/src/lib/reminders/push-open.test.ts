import { describe, expect, it, vi } from "vitest";
import { openPushHref, type PushOpenClients, type PushOpenWindow } from "./push-open.js";

const ORIGIN = "https://neo.test";
const HREF = "/event/jp/180";

type Tab = PushOpenWindow & { calls: string[] };

/** A tab that answers the worker's message when `answers`, and refuses focus when `refuses`. */
const tab = ({
  answers = true,
  refuses = false,
  controlled = true,
  url = `${ORIGIN}/me`
} = {}): Tab => {
  const calls: string[] = [];
  return {
    url,
    calls,
    focus: () => {
      calls.push("focus");
      return refuses ? Promise.reject(new Error("Not allowed to focus")) : Promise.resolve();
    },
    navigate: (to) => {
      calls.push(`navigate ${to}`);
      return controlled ? Promise.resolve() : Promise.reject(new TypeError("not controlled"));
    },
    postMessage: (message, [port]) => {
      calls.push(`message ${message.href}`);
      if (answers) (port as MessagePort).postMessage(true);
    }
  };
};

const clientsWith = (...windows: Tab[]) => {
  const opened: string[] = [];
  const clients: PushOpenClients = {
    matchAll: () => Promise.resolve(windows),
    openWindow: (url) => {
      opened.push(url);
      return Promise.resolve(null);
    }
  };
  return { clients, opened };
};

describe("openPushHref", () => {
  it("opens a new window when no tab of the site is open", async () => {
    const other = tab({ url: "https://example.com/" });
    const { clients, opened } = clientsWith(other);
    await openPushHref(clients, ORIGIN, HREF, 50);
    expect(opened).toEqual([HREF]);
    expect(other.calls).toEqual([]);
  });

  it("hands the page to an open tab that confirms it", async () => {
    const open = tab();
    const { clients, opened } = clientsWith(open);
    await openPushHref(clients, ORIGIN, HREF, 50);
    expect(open.calls).toEqual(["focus", `message ${HREF}`]);
    expect(opened).toEqual([]);
  });

  it("still sends the page when the browser refuses focus", async () => {
    const open = tab({ refuses: true });
    const { clients } = clientsWith(open);
    await expect(openPushHref(clients, ORIGIN, HREF, 50)).resolves.toBeUndefined();
    expect(open.calls).toContain(`message ${HREF}`);
    expect(open.calls).not.toContain(`navigate ${HREF}`);
  });

  it("loads the page in a tab that stays silent", async () => {
    vi.useFakeTimers();
    try {
      const open = tab({ answers: false });
      const { clients, opened } = clientsWith(open);
      const done = openPushHref(clients, ORIGIN, HREF, 3000);
      await vi.advanceTimersByTimeAsync(3000);
      await done;
      expect(open.calls).toEqual(["focus", `message ${HREF}`, `navigate ${HREF}`]);
      expect(opened).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("opens a window when a silent tab cannot be navigated", async () => {
    const open = tab({ answers: false, controlled: false });
    const { clients, opened } = clientsWith(open);
    await openPushHref(clients, ORIGIN, HREF, 20);
    expect(opened).toEqual([HREF]);
  });
});
