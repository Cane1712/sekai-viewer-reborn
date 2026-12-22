/** The absolute asset base for server reads, or null when only a path-only base is set. */
export const serverAssetBase = (
  internal: string | undefined,
  external: string | undefined
): string | null =>
  [internal, external]
    .map((value) => value?.trim() ?? "")
    .find((value) => /^https?:\/\//i.test(value)) ?? null;
