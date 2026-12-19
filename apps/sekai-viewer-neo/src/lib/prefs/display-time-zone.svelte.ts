// How dates and times read (Settings › Time): the time zone (undefined is the visitor's own), the
// date order and the clock. The layout keeps it in step with the preferences in the browser; the
// server renders with the defaults and the browser's first render replaces those texts.

import type { ClockMode, DateFormat } from "./prefs.js";

export const displayTimeZone = $state<{ current: string | undefined }>({ current: undefined });

export const displayFormat = $state<{ date: DateFormat; clock: ClockMode }>({
  date: "auto",
  clock: "auto"
});
