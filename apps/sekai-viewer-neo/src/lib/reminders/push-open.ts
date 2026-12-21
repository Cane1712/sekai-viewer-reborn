// Opening a tapped reminder's page from the service worker. A tab that is already open gets the
// page as a message (the page opens it as a layer) and confirms on the message's port; a tab
// that stays silent, because it is suspended or never handles the message, is sent to the page
// instead. Focus is asked for but not waited on: some browsers (iOS) refuse it, and the tap has
// already brought the app forward.

import type { PushOpenMessage } from "./push-message.js";

/** How long an open tab has to confirm the page before the worker loads it there. */
export const PUSH_OPEN_CONFIRM_MS = 3000;

export type PushOpenWindow = {
  readonly url: string;
  focus(): Promise<unknown>;
  navigate(url: string): Promise<unknown>;
  postMessage(message: PushOpenMessage, transfer: Transferable[]): void;
};

export type PushOpenClients = {
  matchAll(options: {
    type: "window";
    includeUncontrolled: true;
  }): Promise<readonly PushOpenWindow[]>;
  openWindow(url: string): Promise<unknown>;
};

const confirmed = (open: PushOpenWindow, href: string, waitMs: number): Promise<boolean> =>
  new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => {
      channel.port1.close();
      resolve(false);
    }, waitMs);
    channel.port1.onmessage = () => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(true);
    };
    try {
      open.postMessage({ type: "neo-push-open", href }, [channel.port2]);
    } catch {
      clearTimeout(timer);
      resolve(false);
    }
  });

/** Shows `href` (a path of this site) in an open tab of `origin`, or in a new one. */
export const openPushHref = async (
  clients: PushOpenClients,
  origin: string,
  href: string,
  waitMs = PUSH_OPEN_CONFIRM_MS
): Promise<void> => {
  const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
  const open = windows.find((client) => new URL(client.url).origin === origin);
  if (!open) {
    await clients.openWindow(href);
    return;
  }
  const focused = open.focus().catch(() => null);
  if (!(await confirmed(open, href, waitMs))) {
    try {
      // Rejects for a tab this worker does not control.
      await open.navigate(href);
    } catch {
      await clients.openWindow(href);
    }
  }
  await focused;
};
