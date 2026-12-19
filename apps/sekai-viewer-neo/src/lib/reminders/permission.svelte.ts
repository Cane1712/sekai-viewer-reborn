// Whether this site may show browser notifications (settings › Time and reminders).

export type NotificationState = NotificationPermission | "unsupported";

const read = (): NotificationState =>
  typeof Notification === "undefined" ? "unsupported" : Notification.permission;

class NotificationAccess {
  /** "default" until the visitor answers the browser's question. */
  state = $state<NotificationState>("default");

  /** Reads the browser's answer (call in the browser). */
  refresh(): void {
    this.state = read();
  }

  /** Asks the browser once; it does not ask again after an answer. */
  async request(): Promise<NotificationState> {
    this.refresh();
    if (this.state !== "default") return this.state;
    try {
      await Notification.requestPermission();
    } catch {
      // Older browsers take a callback instead and still update the permission.
    }
    this.refresh();
    return this.state;
  }
}

export const notificationAccess = new NotificationAccess();
