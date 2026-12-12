import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import DateTimeFormatSettings from "./date-time-format-settings.svelte";
import {
  DEFAULT_DATE_TIME_FORMAT_PREFERENCES as AUTO,
  formatDateFormatSample,
  formatDateTime,
  getDateTimeFormatter,
  parseDateFormatPreference,
  parseTimeFormatPreference,
  readDateTimeFormatPreferences,
  renewDateTimeFormatCookies,
  saveDateFormatPreference,
  saveTimeFormatPreference,
  type DateTimeFormatPreferences
} from "./date-time-format";
import ContextHost from "./test-fixtures/date-time-format-context-host.svelte";

// 2026-12-10 15:04 UTC; every case below formats in UTC so it does not depend on the runner.
const value = Date.UTC(2026, 11, 10, 15, 4);
const utc = { timeZone: "UTC" } as const;
const dateTime = {
  ...utc,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit"
} as const;
const prefs = (
  timeFormat: DateTimeFormatPreferences["timeFormat"],
  dateFormat: DateTimeFormatPreferences["dateFormat"]
): DateTimeFormatPreferences => ({ timeFormat, dateFormat });

const clearCookies = (): void => {
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; Max-Age=0; Path=/`;
  }
};

afterEach(() => {
  clearCookies();
});

describe("preference parsing", () => {
  it("accepts only known values", () => {
    expect(parseTimeFormatPreference("12")).toBe("12");
    expect(parseTimeFormatPreference("24")).toBe("24");
    expect(parseTimeFormatPreference("auto")).toBe("auto");
    expect(parseTimeFormatPreference("13")).toBeNull();
    expect(parseDateFormatPreference("dmy")).toBe("dmy");
    expect(parseDateFormatPreference("ydm")).toBeNull();
  });

  it("reads both cookies, falling back to auto", () => {
    const cookies: Record<string, string> = { sekai_time_format: "24", sekai_date_format: "ymd" };
    expect(readDateTimeFormatPreferences((name) => cookies[name])).toEqual(prefs("24", "ymd"));
    expect(readDateTimeFormatPreferences(() => undefined)).toEqual(AUTO);
    expect(readDateTimeFormatPreferences(() => "nonsense")).toEqual(AUTO);
  });
});

describe("cookies", () => {
  it("saves each preference to its shared cookie", () => {
    saveTimeFormatPreference("12", null);
    saveDateFormatPreference("dmy", null);
    expect(document.cookie).toContain("sekai_time_format=12");
    expect(document.cookie).toContain("sekai_date_format=dmy");
  });

  it("renews valid cookies and leaves unknown ones alone", () => {
    const write = vi.spyOn(document, "cookie", "set");
    document.cookie = "sekai_time_format=24; Path=/";
    document.cookie = "sekai_date_format=future-format; Path=/";
    write.mockClear();
    renewDateTimeFormatCookies(null);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]?.[0]).toMatch(/^sekai_time_format=24; Path=\/; Max-Age=31536000/);
    write.mockRestore();
  });
});

describe("formatDateTime", () => {
  it("matches Intl.DateTimeFormat exactly with auto", () => {
    for (const locale of ["en", "ja", "de", "zh-CN"]) {
      for (const options of [
        dateTime,
        { ...utc, dateStyle: "medium", timeStyle: "short" },
        { ...utc, dateStyle: "medium" },
        { ...utc, timeStyle: "short" },
        { ...utc, month: "2-digit", day: "2-digit" },
        { ...utc, weekday: "short" }
      ] satisfies Intl.DateTimeFormatOptions[]) {
        expect(formatDateTime(value, locale, AUTO, options)).toBe(
          new Intl.DateTimeFormat(locale, options).format(value)
        );
      }
    }
  });

  it("sets the hour cycle and keeps the locale's date with an auto date format", () => {
    expect(formatDateTime(value, "en", prefs("24", "auto"), dateTime)).toBe("12/10/2026, 15:04");
    expect(formatDateTime(value, "de", prefs("12", "auto"), dateTime)).toBe(
      new Intl.DateTimeFormat("de", { ...dateTime, hour12: true }).format(value)
    );
    expect(
      formatDateTime(value, "en", prefs("24", "auto"), {
        ...utc,
        hour12: true,
        hour: "2-digit",
        minute: "2-digit"
      })
    ).toBe("15:04");
    expect(formatDateTime(value, "en", prefs("24", "auto"), { ...utc, timeStyle: "short" })).toBe(
      "15:04"
    );
  });

  it("leaves a date without a time alone under a time format", () => {
    const options = { ...utc, dateStyle: "medium" } as const;
    expect(formatDateTime(value, "en", prefs("24", "auto"), options)).toBe("Dec 10, 2026");
  });

  it("prints the date as numbers in the chosen order", () => {
    expect(formatDateTime(value, "en", prefs("auto", "ymd"), dateTime)).toBe("2026-12-10 03:04 PM");
    expect(formatDateTime(value, "en", prefs("24", "mdy"), dateTime)).toBe("12/10/2026 15:04");
    expect(formatDateTime(value, "ja", prefs("12", "dmy"), dateTime)).toBe(
      `10/12/2026 ${new Intl.DateTimeFormat("ja", { ...utc, hour: "2-digit", minute: "2-digit", hour12: true }).format(value)}`
    );
  });

  it("turns a medium date into numbers and keeps month/day without a year", () => {
    const medium = { ...utc, dateStyle: "medium", timeStyle: "short" } as const;
    expect(formatDateTime(value, "en", prefs("24", "ymd"), medium)).toBe("2026-12-10 15:04");
    expect(formatDateTime(value, "en", prefs("auto", "dmy"), { ...utc, dateStyle: "medium" })).toBe(
      "10/12/2026"
    );
    const monthDay = { ...utc, month: "2-digit", day: "2-digit" } as const;
    expect(formatDateTime(value, "en", prefs("auto", "ymd"), monthDay)).toBe("12-10");
    expect(formatDateTime(value, "en", prefs("auto", "mdy"), monthDay)).toBe("12/10");
    expect(formatDateTime(value, "en", prefs("auto", "dmy"), monthDay)).toBe("10/12");
  });

  it("keeps a weekday before a numeric date, and a weekday alone as it is", () => {
    const options = { ...utc, weekday: "short", month: "2-digit", day: "2-digit" } as const;
    expect(formatDateTime(value, "en", prefs("auto", "ymd"), options)).toBe("Thu 12-10");
    expect(formatDateTime(value, "en", prefs("24", "ymd"), { ...utc, weekday: "short" })).toBe(
      "Thu"
    );
  });

  it("leaves a date without both month and day to Intl", () => {
    const yearMonth = { ...utc, year: "numeric", month: "long" } as const;
    expect(formatDateTime(value, "en", prefs("24", "ymd"), yearMonth)).toBe(
      new Intl.DateTimeFormat("en", yearMonth).format(value)
    );
    const dayTime = { ...utc, day: "2-digit", hour: "2-digit", minute: "2-digit" } as const;
    expect(formatDateTime(value, "en", prefs("24", "dmy"), dayTime)).toBe(
      new Intl.DateTimeFormat("en", { ...dayTime, hourCycle: "h23" }).format(value)
    );
  });

  it("keeps the caller's hour cycle under an auto time format", () => {
    const options = { ...dateTime, hourCycle: "h23" } as const;
    expect(formatDateTime(value, "en", prefs("auto", "ymd"), options)).toBe("2026-12-10 15:04");
    expect(formatDateTime(value, "en", prefs("12", "ymd"), options)).toBe("2026-12-10 03:04 PM");
  });

  it("follows the time zone option for the date parts", () => {
    const tokyo = { ...dateTime, timeZone: "Asia/Tokyo" };
    expect(formatDateTime(Date.UTC(2026, 11, 10, 20), "en", prefs("24", "ymd"), tokyo)).toBe(
      "2026-12-11 05:00"
    );
  });

  it("caches formatters per locale, preferences, and options", () => {
    const first = getDateTimeFormatter("en", prefs("24", "ymd"), dateTime);
    expect(getDateTimeFormatter("en", prefs("24", "ymd"), dateTime)).toBe(first);
    expect(getDateTimeFormatter("en", prefs("12", "ymd"), dateTime)).not.toBe(first);
    expect(getDateTimeFormatter("ja", prefs("24", "ymd"), dateTime)).not.toBe(first);
  });

  it("snapshots live preferences when it builds a formatter", () => {
    const live = { timeFormat: "auto", dateFormat: "ymd" } as {
      timeFormat: DateTimeFormatPreferences["timeFormat"];
      dateFormat: DateTimeFormatPreferences["dateFormat"];
    };
    const formatter = getDateTimeFormatter("en", live, {
      ...utc,
      month: "2-digit",
      day: "2-digit"
    });
    live.dateFormat = "dmy";
    expect(formatter.format(value)).toBe("12-10");
  });

  it("evicts the oldest formatter past the cache limit", () => {
    const first = getDateTimeFormatter("en", AUTO, { ...utc, hour: "numeric" });
    for (let index = 0; index < 200; index += 1) {
      getDateTimeFormatter(`en-x-a${index}`, AUTO, { ...utc, hour: "numeric" });
    }
    expect(getDateTimeFormatter("en", AUTO, { ...utc, hour: "numeric" })).not.toBe(first);
  });
});

describe("formatDateFormatSample", () => {
  it("shows the sample date in each format", () => {
    expect(formatDateFormatSample("ymd", "en")).toBe("2026-12-31");
    expect(formatDateFormatSample("mdy", "en")).toBe("12/31/2026");
    expect(formatDateFormatSample("dmy", "en")).toBe("31/12/2026");
    expect(formatDateFormatSample("auto", "de")).toBe("31.12.2026");
  });
});

describe("date and time format context", () => {
  it("reads the preferences the layout set", () => {
    render(ContextHost, { preferences: prefs("24", "dmy") });
    expect(screen.getByRole("status").textContent).toBe("24 dmy");
  });

  it("falls back to auto outside a layout", () => {
    render(ContextHost, {});
    expect(screen.getByRole("status").textContent).toBe("auto auto");
  });
});

describe("DateTimeFormatSettings", () => {
  const labels = {
    timeFormat: "Time format",
    dateFormat: "Date format",
    auto: "Auto",
    hour12: "12-hour",
    hour24: "24-hour"
  };

  it("marks the current options and reports a choice", async () => {
    const onTimeFormatChange = vi.fn();
    const onDateFormatChange = vi.fn();
    render(DateTimeFormatSettings, {
      locale: "en",
      timeFormat: "24",
      dateFormat: "auto",
      labels,
      onTimeFormatChange,
      onDateFormatChange
    });

    const time = screen.getByRole("group", { name: "Time format" });
    const date = screen.getByRole("group", { name: "Date format" });
    expect(time.textContent?.replaceAll(/\s/g, "")).toBe("Auto12-hour24-hour");
    expect(screen.getByRole("button", { name: "24-hour" }).getAttribute("aria-pressed")).toBe(
      "true"
    );
    expect(date.textContent?.replaceAll(/\s/g, "")).toBe("Auto2026-12-3112/31/202631/12/2026");

    await fireEvent.click(screen.getByRole("button", { name: "12-hour" }));
    expect(onTimeFormatChange).toHaveBeenCalledWith("12");
    await fireEvent.click(screen.getByRole("button", { name: "31/12/2026" }));
    expect(onDateFormatChange).toHaveBeenCalledWith("dmy");
  });

  it("lays the formats out as rows with a date format select", async () => {
    const onTimeFormatChange = vi.fn();
    const onDateFormatChange = vi.fn();
    render(DateTimeFormatSettings, {
      locale: "en",
      timeFormat: "auto",
      dateFormat: "mdy",
      labels,
      layout: "rows",
      onTimeFormatChange,
      onDateFormatChange
    });

    const time = screen.getByRole("group", { name: "Time format" });
    expect(time.textContent?.replaceAll(/\s/g, "")).toBe("Auto12-hour24-hour");
    expect(screen.getByRole("button", { name: "Auto" }).getAttribute("aria-pressed")).toBe("true");
    await fireEvent.click(screen.getByRole("button", { name: "24-hour" }));
    expect(onTimeFormatChange).toHaveBeenCalledWith("24");

    const date = screen.getByRole<HTMLSelectElement>("combobox", { name: "Date format" });
    expect([...date.options].map((option) => option.textContent)).toEqual([
      "Auto",
      "2026-12-31",
      "12/31/2026",
      "31/12/2026"
    ]);
    expect(date.value).toBe("mdy");
    await fireEvent.change(date, { target: { value: "ymd" } });
    expect(onDateFormatChange).toHaveBeenCalledWith("ymd");
    date.value = "unexpected";
    await fireEvent.change(date);
    expect(onDateFormatChange).toHaveBeenCalledTimes(1);
  });
});
