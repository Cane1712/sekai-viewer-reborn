import { normalizeUiLocale } from "#lib/i18n/region.js";
import {
  formatDateTime,
  type DateTimeFormatPreferences
} from "@platform/ui-shell/date-time-format";

const DISPLAY_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit"
};

export const formatDisplayDateTime = (
  value: string | number | null,
  localeValue: string,
  preferences: DateTimeFormatPreferences
): string => {
  if (!value) {
    return "--";
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return String(value);
  }

  return formatDateTime(
    parsedDate,
    normalizeUiLocale(localeValue),
    preferences,
    DISPLAY_DATE_TIME_OPTIONS
  );
};

export const toTimestampMs = (value: string | number | null): number | null => {
  if (value === null) {
    return null;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return null;
    }

    return value > 1e12 ? value : value * 1000;
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  if (/^\d+$/.test(normalized)) {
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) {
      return null;
    }

    return parsed > 1e12 ? parsed : parsed * 1000;
  }

  const dateValue = new Date(normalized).getTime();
  return Number.isNaN(dateValue) ? null : dateValue;
};
