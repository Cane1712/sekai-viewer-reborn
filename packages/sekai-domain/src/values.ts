// Readers for the master API's JSON, whose generated types are mostly `unknown`.

export type Json = Record<string, unknown>;

export const obj = (value: unknown): Json | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : null;

export const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const objs = (value: unknown): Json[] =>
  arr(value)
    .map(obj)
    .filter((item): item is Json => item !== null);

export const str = (value: unknown): string | null => {
  if (typeof value === "string") return value.length > 0 ? value : null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
};

export const num = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

export const bool = (value: unknown): boolean => value === true;

/** A timestamp in milliseconds; the API sends numbers or numeric strings. */
export const time = (value: unknown): number | null => {
  const parsed = num(value);
  return parsed !== null && parsed > 0 ? parsed : null;
};
