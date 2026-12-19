// The urgent countdown (DESIGN.md › Motion › Live effects): under a day left it shows seconds, and
// it presses harder as the end nears (bar, stripes), without pulsing.

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** 0 above 6 h left; 1 (ON AIR blinks faster) under 6 h; 2 (draining bar, stripes) under 1 h; 3 (faster stripes) under 10 min. */
export type Urgency = 0 | 1 | 2 | 3;

export const urgencyLevel = (left: number): Urgency =>
  left <= 0 ? 0 : left < 10 * MINUTE ? 3 : left < HOUR ? 2 : left < 6 * HOUR ? 1 : 0;

/** Whether the countdown shows seconds: under a day left. */
export const showsSeconds = (left: number): boolean => left > 0 && left < DAY;

/** "hh:mm:ss" of `left`, under a day. */
export const clockWithSeconds = (left: number): string => {
  const seconds = Math.max(0, Math.floor(left / SECOND));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
};

/** How full the last hour's bar is: 1 at an hour left, 0 at the end. */
export const lastHourFraction = (left: number): number => Math.min(1, Math.max(0, left / HOUR));
