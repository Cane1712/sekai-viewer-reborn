// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { notificationAccess } from "./permission.svelte.js";

vi.mock("./push.js", () => ({ pushSupported: () => true }));

const stubPermission = (permission: NotificationPermission, answer?: NotificationPermission) => {
  const stub = {
    permission,
    requestPermission: vi.fn(async () => {
      if (answer) stub.permission = answer;
      return stub.permission;
    })
  };
  vi.stubGlobal("Notification", stub);
  return stub;
};

afterEach(() => vi.unstubAllGlobals());

describe("notificationAccess", () => {
  it("allows reminders only once notifications are granted", () => {
    stubPermission("default");
    notificationAccess.refresh();
    expect(notificationAccess.allowed).toBe(false);
    stubPermission("denied");
    notificationAccess.refresh();
    expect(notificationAccess.allowed).toBe(false);
    stubPermission("granted");
    notificationAccess.refresh();
    expect(notificationAccess.allowed).toBe(true);
  });

  it("asks the browser while it has not answered, and reads the answer", async () => {
    const stub = stubPermission("default", "granted");
    expect(await notificationAccess.request()).toBe("granted");
    expect(stub.requestPermission).toHaveBeenCalledOnce();
    expect(notificationAccess.allowed).toBe(true);
  });

  it("does not ask again after an answer", async () => {
    const stub = stubPermission("denied");
    expect(await notificationAccess.request()).toBe("denied");
    expect(stub.requestPermission).not.toHaveBeenCalled();
  });

  it("is unsupported without the Notification API", () => {
    vi.stubGlobal("Notification", undefined);
    notificationAccess.refresh();
    expect(notificationAccess.state).toBe("unsupported");
    expect(notificationAccess.allowed).toBe(false);
  });
});
