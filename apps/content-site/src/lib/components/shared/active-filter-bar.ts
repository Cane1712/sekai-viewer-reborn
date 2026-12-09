/** The icon a chip shows, the same one the filter dialog uses for that value. */
export type ActiveFilterIcon =
  | { kind: "unit"; unit: string; mapNoneToPiapro?: boolean }
  | { kind: "character"; characterId: string }
  | { kind: "image"; src: string }
  | { kind: "icon"; icon: string };

/** One applied filter value, shown as a removable chip above a list. */
export type ActiveFilterChip<G extends string = string> = {
  /** Stable and unique within the bar: `<group>:<value>`. */
  key: string;
  /** The page's own name for the filter field the value belongs to. */
  group: G;
  value: string;
  label: string;
  icon?: ActiveFilterIcon;
};

/** How one filter field of a page turns into chips. */
export type ActiveFilterSpec<G extends string = string> =
  /** A free-text field: one `Label: value` chip while it is not empty. */
  | { kind: "text"; group: G; label: string; value: string }
  /** A switch: one chip with its label while it is on. */
  | { kind: "toggle"; group: G; label: string; active: boolean; icon?: ActiveFilterIcon }
  /** A multi-select: one chip per selected value. */
  | {
      kind: "values";
      group: G;
      values: readonly string[];
      label: (value: string) => string;
      icon?: (value: string) => ActiveFilterIcon | undefined;
    };

const chip = <G extends string>(
  group: G,
  value: string,
  label: string,
  icon?: ActiveFilterIcon
): ActiveFilterChip<G> => ({
  key: `${group}:${value}`,
  group,
  value,
  label,
  ...(icon && { icon })
});

/** The chips for a page's applied filters, in the order of its specs. */
export const buildActiveFilterChips = <G extends string>(
  specs: readonly ActiveFilterSpec<G>[]
): ActiveFilterChip<G>[] =>
  specs.flatMap((spec): ActiveFilterChip<G>[] => {
    if (spec.kind === "text") {
      const value = spec.value.trim();
      return value ? [chip(spec.group, value, `${spec.label}: ${value}`)] : [];
    }
    if (spec.kind === "toggle") {
      return spec.active ? [chip(spec.group, "true", spec.label, spec.icon)] : [];
    }
    return [...new Set(spec.values)]
      .filter((value) => value.length > 0)
      .map((value) => chip(spec.group, value, spec.label(value), spec.icon?.(value)));
  });

/**
 * The chip that takes focus once `removedKey` is gone, chosen from the chips left after the
 * update (`currentKeys`): the first one after it in the old order, else the last one before
 * it, else none (the caller then focuses the filter button). A removal can take other chips
 * with it, such as the support units with Virtual Singer.
 */
export const getChipFocusTargetKey = (
  previousKeys: readonly string[],
  removedKey: string,
  currentKeys: readonly string[]
): string | null => {
  const index = previousKeys.indexOf(removedKey);
  if (index === -1) return null;
  const surviving = new Set(currentKeys);
  const after = previousKeys.slice(index + 1).find((key) => surviving.has(key));
  return after ?? previousKeys.slice(0, index).findLast((key) => surviving.has(key)) ?? null;
};

/** `values` without `value`. */
export const withoutValue = (values: readonly string[], value: string): string[] =>
  values.filter((entry) => entry !== value);

/** For the `default` of a switch over chip groups: fails to compile if a group is unhandled. */
export const ignoreUnhandledFilterGroup = (group: never): void => {
  void group;
};

/**
 * The card unit filter without `unit`. The support unit filter only applies while Virtual
 * Singer (`piapro`) is selected, as in the filter dialog, so removing it drops the support units.
 */
export const removeCardUnitFilter = (
  units: readonly string[],
  supportUnits: readonly string[],
  unit: string
): { unit: string[]; supportUnit: string[] } => {
  const nextUnits = withoutValue(units, unit);
  return { unit: nextUnits, supportUnit: nextUnits.includes("piapro") ? [...supportUnits] : [] };
};

/**
 * The count line of the active filter bar.
 *
 * While the list loads its first page (`loading`), the count is pending and the bar shows a
 * placeholder in its place. Once loaded, the count is the first page's total, or nothing when
 * the API left the total out (`total` null).
 *
 * The lists also hide spoilers on the client, although they already ask the API to leave them
 * out (`spoiler=false`). The count assumes the API does: a loaded item that the page hides is
 * the only sign that it did not, and then the total counts items the list does not show. In
 * that case the count is the visible results once every page has loaded (`hasNext` false), and
 * nothing before that.
 */
export const getActiveFilterCount = <T>({
  loading,
  total,
  items,
  visibleItems,
  hasNext,
  format
}: {
  loading: boolean;
  total: number | null;
  items: readonly T[];
  visibleItems: readonly T[];
  hasNext: boolean;
  format: (count: number) => string;
}): { label: string | null; pending: boolean } => {
  if (loading) return { label: null, pending: true };
  if (total === null) return { label: null, pending: false };
  if (visibleItems.length === items.length) return { label: format(total), pending: false };
  return { label: hasNext ? null : format(visibleItems.length), pending: false };
};
