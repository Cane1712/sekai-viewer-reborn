import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import { getEventPrediction } from "#classic/server/event-prediction.js";
import { getRegionCurrentEvents } from "#classic/server/region-current-events.js";
import { getMasterApiBaseUrl } from "#tools/lib/server/config.js";
import { load as rebornLoad } from "#tools/routes/tracker/[region]/+page.server.js";
import type { PageServerData as RebornData } from "#tools-types/tracker/[region]/$types.js";
import type { PageServerLoad } from "./$types";

// The prediction and the region overview stream and never reject. An invalid selection gets
// neither, as Reborn's load reads nothing upstream for it.
export const load: PageServerLoad = async (event) => {
  const reborn = await callRebornLoad<RebornData>(rebornLoad, event);
  if (reborn.selectionStatus !== "valid") {
    return { ...reborn, prediction: Promise.resolve(null), regionEvents: null };
  }
  // The prediction is for the event running now; a chosen event needs it only when it is that one.
  const { eventId } = reborn.selection;
  const prediction =
    eventId === null
      ? getEventPrediction(reborn.region)
      : reborn.catalog.then(
          (catalog) =>
            catalog?.currentEvent?.id === eventId ? getEventPrediction(reborn.region) : null,
          () => null
        );
  const regionEvents = getRegionCurrentEvents(getMasterApiBaseUrl());
  regionEvents.catch(() => {});
  return { ...reborn, prediction, regionEvents };
};
