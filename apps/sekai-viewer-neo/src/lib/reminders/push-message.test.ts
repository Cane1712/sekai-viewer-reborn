import { describe, expect, it } from "vitest";
import {
  parsePushReminder,
  pushNotificationText,
  pushTextKeys,
  readPushOpenMessage
} from "./push-message.js";
import { reminderKinds, type Reminder } from "./reminders.js";

const message = {
  v: 1,
  key: "event-start:jp:180",
  kind: "eventStart",
  at: 1_797_800_000_000,
  region: "jp",
  href: "/event/jp/180",
  name: "Sound of Spring",
  characterId: null
};

const reminder = (overrides: Partial<Reminder>): Reminder => ({
  key: "k",
  kind: "eventStart",
  at: 0,
  region: "jp",
  href: "/",
  name: "Sound of Spring",
  characterId: null,
  ...overrides
});

describe("push text keys", () => {
  it("hold every kind's strings and every character", () => {
    for (const kind of reminderKinds) {
      expect(pushTextKeys).toContain(`reminders.${kind}.title`);
    }
    expect(pushTextKeys).toContain("character.26");
  });
});

describe("parsePushReminder", () => {
  it("reads a reminder", () => {
    expect(parsePushReminder(message)).toEqual({
      key: "event-start:jp:180",
      kind: "eventStart",
      at: 1_797_800_000_000,
      region: "jp",
      href: "/event/jp/180",
      name: "Sound of Spring",
      characterId: null
    });
  });

  it("takes missing optional fields as null", () => {
    const rest: Record<string, unknown> = { ...message };
    delete rest.region;
    delete rest.name;
    expect(parsePushReminder({ ...rest, kind: "birthday", characterId: 21 })).toMatchObject({
      region: null,
      name: null,
      characterId: 21
    });
  });

  it("cuts a long name", () => {
    expect(parsePushReminder({ ...message, name: "x".repeat(500) })?.name).toHaveLength(200);
  });

  it.each([
    ["no object", null],
    ["a string", "hello"],
    ["another version", { ...message, v: 2 }],
    ["an empty key", { ...message, key: "" }],
    ["a long key", { ...message, key: "k".repeat(129) }],
    ["an unknown kind", { ...message, kind: "gacha" }],
    ["no time", { ...message, at: "soon" }],
    ["an endless time", { ...message, at: Number.POSITIVE_INFINITY }],
    ["an unknown server", { ...message, region: "us" }],
    ["another site", { ...message, href: "https://example.com/" }],
    ["a protocol-relative link", { ...message, href: "//example.com/" }],
    ["a backslash link", { ...message, href: "/\\example.com" }],
    ["a long link", { ...message, href: `/${"a".repeat(600)}` }],
    ["a name that is no text", { ...message, name: 3 }],
    ["a bad character", { ...message, characterId: -1 }],
    ["a fractional character", { ...message, characterId: 1.5 }]
  ])("refuses %s", (_label, data) => {
    expect(parsePushReminder(data)).toBeNull();
  });
});

describe("pushNotificationText", () => {
  const messages = {
    "reminders.eventStart.title": "イベント開始",
    "reminders.eventStart.body": "{name}・{server}",
    "reminders.birthday.title": "{name}、誕生日おめでとう！",
    "character.21": "初音ミク"
  };

  it("writes an event start in the kept language", () => {
    expect(pushNotificationText(messages, reminder({}))).toEqual({
      title: "イベント開始",
      body: "Sound of Spring・JP"
    });
  });

  it("falls back to English for a string the language lacks", () => {
    expect(pushNotificationText(messages, reminder({ kind: "eventEnd" }))).toEqual({
      title: "An event ends in 1 hour",
      body: "Sound of Spring · JP"
    });
  });

  it("writes English when nothing is kept", () => {
    expect(
      pushNotificationText(null, reminder({ kind: "birthday", region: null, characterId: 21 }))
    ).toEqual({
      title: "Happy birthday, Hatsune Miku!",
      body: "Today is Hatsune Miku's birthday."
    });
  });

  it("names the character in the kept language", () => {
    expect(
      pushNotificationText(messages, reminder({ kind: "birthday", characterId: 21 })).title
    ).toBe("初音ミク、誕生日おめでとう！");
  });

  it("writes a new card of an oshi", () => {
    expect(
      pushNotificationText(
        null,
        reminder({ kind: "oshiCard", name: "Under the Stars", characterId: 1, region: "en" })
      )
    ).toEqual({ title: "New Ichika Hoshino card", body: "Under the Stars is out now on EN." });
  });

  it("writes a virtual live with and without its name", () => {
    expect(pushNotificationText(null, reminder({ kind: "live", name: "Live A" }))).toEqual({
      title: "A virtual live is starting",
      body: "Live A"
    });
    expect(pushNotificationText(null, reminder({ kind: "live", name: null })).body).toBe(
      "A show you asked to be reminded of starts now."
    );
  });

  it("draws a dash for a missing character and keeps an unknown placeholder", () => {
    const text = pushNotificationText(
      { "reminders.birthday.body": "{name} {unknown}" },
      reminder({ kind: "birthday", characterId: null })
    );
    expect(text.body).toBe("— {unknown}");
  });
});

describe("readPushOpenMessage", () => {
  it("reads an open message", () => {
    expect(readPushOpenMessage({ type: "neo-push-open", href: "/event/jp/1" })).toEqual({
      type: "neo-push-open",
      href: "/event/jp/1"
    });
  });

  it.each([null, "x", { type: "other", href: "/" }, { type: "neo-push-open", href: "//a.b" }])(
    "ignores %j",
    (data) => {
      expect(readPushOpenMessage(data)).toBeNull();
    }
  );
});
