/** One family's summary on the All tab, as it streams in. */
export type MissionFamilyTotal = {
  status: "loading" | "ready" | "error";
  total: number | null;
};

/**
 * The number of missions across every family, shown under the page title on the All tab.
 * Null until each family has loaded with a known total, so the count never shows a partial
 * sum or changes as later families arrive.
 */
export const getMissionOverviewTotal = (
  summaries: readonly (MissionFamilyTotal | undefined)[]
): number | null => {
  if (summaries.length === 0) return null;
  let sum = 0;
  for (const summary of summaries) {
    if (summary?.status !== "ready" || summary.total === null) return null;
    sum += summary.total;
  }
  return sum;
};
