// The remaining time in days, hours and minutes, rounded, with zero units left out ("3 days,
// 4 hours, 12 minutes"). The unit words come from Intl in the visitor's locale.

const UNITS = [
  { unit: "day", minutes: 1440 },
  { unit: "hour", minutes: 60 },
  { unit: "minute", minutes: 1 }
] as const;

export const humanizeRemaining = (ms: number, locale = "en"): string => {
  let rest = Math.max(0, Math.round(ms / 60_000));
  const parts: string[] = [];
  for (const { unit, minutes } of UNITS) {
    const value = Math.floor(rest / minutes);
    rest -= value * minutes;
    if (value > 0) parts.push(formatUnit(value, unit, locale));
  }
  return parts.length > 0 ? parts.join(", ") : formatUnit(0, "minute", locale);
};

const formatUnit = (value: number, unit: string, locale: string): string => {
  try {
    return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(
      value
    );
  } catch {
    return `${value} ${unit}${value === 1 ? "" : "s"}`;
  }
};
