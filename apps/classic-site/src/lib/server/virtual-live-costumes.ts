// The MC spawn row shows the character's head and body costume thumbnails: the
// character3d's `headCostume3dId` / `bodyCostume3dId` (raw `character3ds`, which the master API
// batch does not return) named by the costume's asset bundle (`thumbnail/costume/{name}.webp`).
// They go into the spawn event's attributes as `headCostumeThumbnailUrl` and
// `bodyCostumeThumbnailUrl`. A failed lookup leaves the event without them and calls
// `onIncomplete`; a costume the API does not know is left out without it.
import { getCostume3DsByRegionById } from "@platform/sekai-master-api-sdk";
import { getRemoteAssetEndpointURL } from "#content/lib/assets/index.js";
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import type { VirtualLiveTimelineDocument } from "#content/lib/domain/virtual-live-timeline.js";
import { fetchRawMasterTable, isRawMasterRegion } from "./master-db-raw";

type RawCharacter3D = { id?: unknown; headCostume3dId?: unknown; bodyCostume3dId?: unknown };

const MAX_COSTUME_LOOKUPS = 40;
const FETCH_TIMEOUT_MS = 10_000;
const BUNDLE_NAME = /^[A-Za-z0-9_-]+$/;

const getNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const getString = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const getObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;

export const addCostumeThumbnails = async (
  document: VirtualLiveTimelineDocument,
  baseUrl: string,
  region: SupportedRegion,
  onIncomplete: () => void = () => {}
): Promise<VirtualLiveTimelineDocument> => {
  const spawnIds = new Set(
    document.events
      .filter((event) => event.type === "spawn" && event.character3dId !== null)
      .map((event) => event.character3dId as number)
  );
  if (spawnIds.size === 0 || !isRawMasterRegion(region)) return document;
  try {
    const rows = await fetchRawMasterTable<RawCharacter3D>(region, "character3ds");
    if (!rows) {
      onIncomplete();
      return document;
    }
    const costumesOf = new Map<number, { head: number | null; body: number | null }>();
    for (const row of rows) {
      const id = getNumber(row.id);
      if (id === null || !spawnIds.has(id)) continue;
      costumesOf.set(id, {
        head: getNumber(row.headCostume3dId),
        body: getNumber(row.bodyCostume3dId)
      });
    }
    const costumeIds = [
      ...new Set(
        [...costumesOf.values()].flatMap((entry) =>
          [entry.head, entry.body].filter((id): id is number => id !== null && id > 0)
        )
      )
    ].slice(0, MAX_COSTUME_LOOKUPS);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const bundles = new Map<number, string>();
    try {
      await Promise.all(
        costumeIds.map(async (id) => {
          try {
            const response = await getCostume3DsByRegionById({
              baseUrl,
              path: { region, id },
              signal: controller.signal
            });
            if (response.error && response.response?.status !== 404) onIncomplete();
            const bundle = response.error
              ? null
              : getString(getObject(response.data)?.assetbundleName);
            if (bundle && BUNDLE_NAME.test(bundle)) bundles.set(id, bundle);
          } catch {
            onIncomplete();
          }
        })
      );
    } finally {
      clearTimeout(timeout);
    }
    const thumbnailOf = (id: number | null): string | null => {
      const bundle = id === null ? undefined : bundles.get(id);
      return bundle ? getRemoteAssetEndpointURL(`thumbnail/costume/${bundle}.webp`, region) : null;
    };
    return {
      ...document,
      events: document.events.map((event) => {
        if (event.type !== "spawn" || event.character3dId === null) return event;
        const costumes = costumesOf.get(event.character3dId);
        if (!costumes) return event;
        const head = thumbnailOf(costumes.head);
        const body = thumbnailOf(costumes.body);
        return {
          ...event,
          attributes: {
            ...event.attributes,
            ...(head ? { headCostumeThumbnailUrl: head } : {}),
            ...(body ? { bodyCostumeThumbnailUrl: body } : {})
          }
        };
      })
    };
  } catch {
    onIncomplete();
    return document;
  }
};
