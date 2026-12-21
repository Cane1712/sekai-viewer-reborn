// Settings › Reminders: shows the reminders sekai-api pushes, and opens a reminder's page when
// its notification is tapped. It caches nothing and does not handle fetches.

import {
  parsePushReminder,
  pushNotificationText,
  PUSH_TEXT_CACHE,
  PUSH_TEXT_URL
} from "#lib/reminders/push-message.js";
import { openPushHref } from "#lib/reminders/push-open.js";

const worker = self as unknown as ServiceWorkerGlobalScope;

const storedText = async (): Promise<Record<string, string> | null> => {
  try {
    const response = await (await caches.open(PUSH_TEXT_CACHE)).match(PUSH_TEXT_URL);
    return response ? ((await response.json()) as Record<string, string>) : null;
  } catch {
    return null;
  }
};

worker.addEventListener("install", () => void worker.skipWaiting());
worker.addEventListener("activate", (event) => event.waitUntil(worker.clients.claim()));

worker.addEventListener("push", (event) => {
  let data: unknown;
  try {
    data = event.data?.json() ?? null;
  } catch {
    data = null;
  }
  const reminder = parsePushReminder(data);
  if (!reminder) return;
  event.waitUntil(
    storedText().then((messages) => {
      const { title, body } = pushNotificationText(messages, reminder);
      return worker.registration.showNotification(title, {
        body,
        tag: reminder.key,
        icon: "/icon-192.png",
        data: { href: reminder.href }
      });
    })
  );
});

worker.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = (event.notification.data as { href?: unknown } | null)?.href;
  if (typeof href !== "string" || !href.startsWith("/") || href.startsWith("//")) return;
  event.waitUntil(openPushHref(worker.clients, worker.location.origin, href));
});
