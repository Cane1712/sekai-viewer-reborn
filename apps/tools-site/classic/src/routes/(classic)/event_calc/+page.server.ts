import { isEventCalcRequest, parseEventCalcQuery } from "#classic/event-calc/query.js";
import { resolveTrackerRegion } from "#classic/legacy-routes.js";
import {
  computeEventCalcResult,
  createEventCalcDependencies,
  loadEventCalcOptions,
  type EventCalcOptions,
  type EventCalcResult
} from "#classic/server/event-calc.js";
import type { PageServerLoad } from "./$types";

// The region is `?region=` only (JP without it), so the page is the same for every visitor.
// The pickers and the result stream in; the form renders immediately.
export const load: PageServerLoad = ({ fetch, url }) => {
  const region = resolveTrackerRegion(url.searchParams.get("region"));
  const inputs = parseEventCalcQuery(url.searchParams);
  const calculated = isEventCalcRequest(url.searchParams);
  const options: Promise<EventCalcOptions> = loadEventCalcOptions(region).catch(() => ({
    status: "unavailable",
    events: [],
    songs: [],
    currentEventId: null
  }));
  const result: Promise<EventCalcResult> = calculated
    ? computeEventCalcResult(inputs, createEventCalcDependencies(region, fetch)).catch(
        (): EventCalcResult => ({ status: "unavailable", reason: "metas" })
      )
    : Promise.resolve({ status: "none" });

  return { region, inputs, calculated, options, result };
};
