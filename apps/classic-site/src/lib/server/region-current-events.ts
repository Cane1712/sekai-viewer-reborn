// The tracker reloads its data on every refresh, so this reads the cached current-event
// metadata instead of asking the master API. Never rejects: a region that fails is "failed".
import type { EventSummary, RegionCurrentEvent } from "#tools/routes/+page.server.js";
import {
  getCurrentEventMetadata,
  type EventMetadataResponse,
  type TrackerEventMetadata
} from "#tools/lib/server/event-catalog.js";
import { trackerSupportedRegions, type TrackerSupportedRegion } from "#tools/lib/regions.js";

export type { RegionCurrentEvent };

const toEventSummary = (event: TrackerEventMetadata): EventSummary => ({
  id: String(event.id),
  name: event.name,
  eventType: event.eventType,
  unit: null,
  startAt: event.startAt,
  aggregateAt: event.aggregateAt,
  closedAt: event.closedAt,
  assetBundleName: event.assetBundleName
});

export const toRegionCurrentEvent = (
  region: TrackerSupportedRegion,
  response: EventMetadataResponse
): RegionCurrentEvent => {
  if (response.status === "available" && response.metadata) {
    return { region, status: "available", event: toEventSummary(response.metadata) };
  }
  // An SDK error (the API answered, typically 404 between events) or an empty payload means the
  // region has no current event; only a network failure is reported as a load failure.
  return response.status === "network-error"
    ? { region, status: "failed", event: null }
    : { region, status: "unavailable", event: null };
};

export const getRegionCurrentEvents = (
  baseUrl: string,
  load: typeof getCurrentEventMetadata = getCurrentEventMetadata
): Promise<RegionCurrentEvent[]> =>
  Promise.all(
    trackerSupportedRegions.map(async (region): Promise<RegionCurrentEvent> => {
      try {
        return toRegionCurrentEvent(region, await load(baseUrl, region));
      } catch {
        return { region, status: "failed", event: null };
      }
    })
  );
