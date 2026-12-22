import { describe, expect, it } from "vitest";
import type { Poll } from "#lib/polls/polls.js";
import { formOf, fromLocalInput, inputOf, newOption, toLocalInput } from "./poll-form.js";

const poll: Poll = {
  id: "p1",
  title: { en: "What next?", ja: "次は?" },
  opensAt: "2026-12-20T00:00:12.345Z",
  closesAt: "2026-12-30T00:00:59.999Z",
  options: [
    { id: "a", text: { en: "A" }, votes: 3 },
    { id: "b", text: { en: "B" }, votes: 0 }
  ]
};

const ZONE = "Asia/Tokyo";

describe("the poll form", () => {
  it("sends an untouched poll as it was, to the millisecond", () => {
    expect(inputOf(formOf(poll, 0, ZONE), poll, ZONE)).toEqual({
      title: poll.title,
      opensAt: poll.opensAt,
      closesAt: poll.closesAt,
      options: [
        { id: "a", text: { en: "A" } },
        { id: "b", text: { en: "B" } }
      ]
    });
  });

  it("sends changed times, texts and options", () => {
    const form = formOf(poll, 0, ZONE);
    form.closesAt = "2027-01-02T12:04";
    form.title.ja = " ";
    form.title.ko = " 다음은? ";
    form.options.push({ ...newOption(), text: { ...newOption().text, en: "C" } });
    expect(inputOf(form, poll, ZONE)).toMatchObject({
      title: { en: "What next?", ko: "다음은?" },
      closesAt: "2027-01-02T03:04:00.000Z",
      options: [{ id: "a" }, { id: "b" }, { text: { en: "C" } }]
    });
    expect(inputOf(form, poll, ZONE)?.title).not.toHaveProperty("ja");
  });

  it("waits until English, the times and two options are there", () => {
    const now = Date.parse("2026-12-22T00:00:00Z");
    const form = formOf(null, now, ZONE);
    expect(inputOf(form, null, ZONE)).toBeNull();
    form.title.en = "Q";
    form.options[0]!.text.en = "A";
    expect(inputOf(form, null, ZONE)).toBeNull();
    form.options[1]!.text.en = "B";
    expect(inputOf(form, null, ZONE)).toMatchObject({ opensAt: "2026-12-22T00:00:00.000Z" });
    form.closesAt = form.opensAt;
    expect(inputOf(form, null, ZONE)).toBeNull();
    form.closesAt = "";
    expect(inputOf(form, null, ZONE)).toBeNull();
  });

  it("reads and writes times in the zone the page shows, over clock changes too", () => {
    const time = Date.parse("2027-01-01T00:00:00Z");
    expect(toLocalInput(time, "Asia/Tokyo")).toBe("2027-01-01T09:00");
    expect(toLocalInput(time, "America/Los_Angeles")).toBe("2026-12-31T16:00");
    for (const at of ["2027-03-28T00:30:00Z", "2027-03-28T01:30:00Z", "2027-10-31T03:00:00Z"]) {
      const value = toLocalInput(Date.parse(at), "Europe/Berlin");
      expect(fromLocalInput(value, "Europe/Berlin")).toBe(Date.parse(at));
    }
    expect(fromLocalInput("", undefined)).toBeNaN();
    // As the field reports a year while it is typed, and the largest it takes.
    for (const value of ["0001-01-01T00:00", "0002-01-01T09:00", "275760-09-13T23:59"]) {
      for (const zone of [undefined, ZONE, "America/Los_Angeles"]) {
        expect(() => fromLocalInput(value, zone)).not.toThrow();
      }
    }
  });
});
