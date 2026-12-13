import { error } from "@sveltejs/kit";
import {
  getCharacter3DsByRegionBatch,
  getGameCharactersByRegionById,
  getVirtualLivesByRegionByIdSetlists
} from "@platform/sekai-master-api-sdk";
import { getRemoteAssetEndpointURL } from "#lib/assets/index.js";
import { isSupportedVirtualLiveRegion } from "#lib/domain/virtual-live-timeline.js";
import type {
  VirtualLiveTimelineCharacter,
  VirtualLiveTimelineDocument,
  VirtualLiveTimelineEvent
} from "#lib/domain/virtual-live-timeline.js";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { formatCharacterName } from "#lib/domain/character.js";
import { parseRouteId } from "#lib/route-id.js";
import { getInternalRemoteAssetBaseUrl, getMasterApiBaseUrl } from "#lib/server/config.js";
import { jsonForEdge, skipPageCache } from "#lib/server/page-cache.js";
import {
  normalizeVirtualLiveMCScenario,
  normalizeVirtualLiveTimeline,
  VirtualLiveTimelineNormalizationError
} from "#lib/server/virtual-live-timeline.js";
import type { RequestHandler } from "./$types";

const MAX_TIMELINE_BYTES = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 10_000;
// The timeline asset is uncached upstream and can take well over 10 s to arrive.
const ASSET_FETCH_TIMEOUT_MS = 30_000;
// `mc` uses the old scenario asset; the other types are new-format `.playable` timelines.
const TIMELINE_SETLIST_TYPES = new Set(["mc", "mc_timeline", "virtual_message"]);
// Without `PAGE_CACHE`; with it, `jsonForEdge` sends the edge headers instead.
const TIMELINE_CACHE_CONTROL =
  "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

type Character3DRecord = { id: number; gameCharacterId: number; unit?: string; name?: string };
const enrichTimeline = async (
  document: VirtualLiveTimelineDocument,
  baseUrl: string,
  region: SupportedRegion,
  bundle: string,
  /** Called when the character names could not all be loaded. */
  onIncomplete: () => void
): Promise<VirtualLiveTimelineDocument> => {
  const documentWithVoices = {
    ...document,
    events: document.events.map((event) => {
      const cue = event.type === "talk" ? getString(event.attributes?.cueName) : null;
      return {
        ...event,
        voiceUrl:
          cue && /^[A-Za-z0-9_-]+$/.test(cue)
            ? getRemoteAssetEndpointURL(`virtual_live/mc/voice/${bundle}/${cue}.mp3`, region)
            : null
      };
    })
  };
  const ids = [
    ...new Set(
      document.events
        .flatMap((event) => [event.character3dId, event.targetCharacter3dId])
        .filter((id): id is number => typeof id === "number" && id > 0)
    )
  ];
  if (ids.length === 0) return documentWithVoices;
  const characterController = new AbortController();
  const characterTimeout = setTimeout(() => characterController.abort(), FETCH_TIMEOUT_MS);
  try {
    let response;
    try {
      response = await getCharacter3DsByRegionBatch({
        baseUrl,
        path: { region },
        query: { ids: ids.slice(0, 100).join(",") },
        signal: characterController.signal
      });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") {
        onIncomplete();
        return documentWithVoices;
      }
      throw cause;
    }
    if (response.error) {
      onIncomplete();
      return documentWithVoices;
    }
    const records = getObject(response.data)?.items;
    const byID = new Map<number, Character3DRecord>(
      (Array.isArray(records) ? records : []).flatMap((value) => {
        const record = getObject(value);
        const id = getNumber(record?.id);
        const gameCharacterId = getNumber(record?.gameCharacterId);
        return id !== null && gameCharacterId !== null
          ? [
              [
                id,
                {
                  id,
                  gameCharacterId,
                  unit: getString(record?.unit) ?? undefined,
                  name: getString(record?.name) ?? undefined
                }
              ]
            ]
          : [];
      })
    );

    // The master API returns the same Japanese `name` for every region from the
    // character3ds batch endpoint, so it cannot be used as a localized display
    // name. Resolve region-localized first/given names from the gameCharacters
    // endpoint (which honors the route region) and build the display name from
    // those, falling back to the Japanese `name` only when no localized name
    // exists. This keeps asset/region behavior intact while fixing the
    // EN/JP name mismatch reported for Virtual Live timelines.
    const gameCharacterIds = [
      ...new Set([...byID.values()].map((record) => record.gameCharacterId))
    ];
    const localizedNames = await resolveLocalizedGameCharacterNames(
      baseUrl,
      region,
      gameCharacterIds,
      characterController,
      onIncomplete
    );
    const displayNameFor = (record: Character3DRecord | null | undefined): string | null => {
      if (!record) return null;
      const localized = localizedNames.get(record.gameCharacterId);
      if (localized) return localized;
      return record.name ?? null;
    };

    const enrich = <T extends VirtualLiveTimelineCharacter | VirtualLiveTimelineEvent>(
      value: T
    ): T => {
      if (value.character3dId === null) return value;
      const record = byID.get(value.character3dId);
      const localName = "characterName" in value ? value.characterName : value.name;
      const displayName = displayNameFor(record) ?? localName;
      return record
        ? {
            ...value,
            gameCharacterId: record.gameCharacterId,
            unit: record.unit ?? null,
            displayName
          }
        : value;
    };
    return {
      ...documentWithVoices,
      characters: documentWithVoices.characters.map(enrich),
      events: documentWithVoices.events.map((event) => {
        const enriched = enrich(event);
        const target =
          event.targetCharacter3dId === null ? null : byID.get(event.targetCharacter3dId);
        return {
          ...enriched,
          targetGameCharacterId: target?.gameCharacterId ?? null,
          targetDisplayName: displayNameFor(target)
        };
      })
    };
  } catch {
    onIncomplete();
    return documentWithVoices;
  } finally {
    clearTimeout(characterTimeout);
  }
};

/**
 * Resolve region-localized character display names from the gameCharacters
 * endpoint. The route `region` drives localization; the master API returns
 * localized `firstName`/`givenName` per region. Returns a map keyed by
 * `gameCharacterId`. Failures degrade to an empty map so callers fall back to
 * the (Japanese) character3d `name`, and call `onIncomplete`.
 */
const resolveLocalizedGameCharacterNames = async (
  baseUrl: string,
  region: SupportedRegion,
  gameCharacterIds: number[],
  controller: AbortController,
  onIncomplete: () => void
): Promise<Map<number, string>> => {
  const map = new Map<number, string>();
  if (gameCharacterIds.length === 0) return map;
  const results = await Promise.all(
    gameCharacterIds.map((id) =>
      getGameCharactersByRegionById({
        baseUrl,
        path: { region, id: String(id) },
        signal: controller.signal
      }).then(
        (response) => (response.error ? null : getObject(response.data)),
        () => null
      )
    )
  );
  if (results.includes(null)) onIncomplete();
  for (const node of results) {
    if (!node) continue;
    const id = getNumber(node.id);
    if (id === null) continue;
    const firstName = getString(node.firstName);
    const givenName = getString(node.givenName);
    const name = formatCharacterName(firstName, givenName, String(id));
    if (name) map.set(id, name);
  }
  return map;
};

const getObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const getNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const getString = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const readLimitedJson = async (response: Response): Promise<unknown> => {
  const contentLength = getNumber(response.headers.get("content-length"));
  if (contentLength !== null && contentLength > MAX_TIMELINE_BYTES)
    throw error(413, "Timeline is too large");
  if (!response.body) throw error(502, "Timeline response has no body");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_TIMELINE_BYTES) {
      await reader.cancel();
      throw error(413, "Timeline is too large");
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw error(502, "Timeline data is malformed");
  }
};

/**
 * The timeline asset of one setlist entry. Throws the endpoint's HTTP errors: 504 when the
 * Master API lookup times out, 502 when it fails, 404 for an unknown or unsupported entry.
 */
const resolveTimelineAsset = async (
  region: string,
  virtualLiveId: number,
  setlistId: number
): Promise<{ setlistType: string; bundleName: string; assetPath: string }> => {
  // Scoped abort controller for the Master API setlist lookup only. It is
  // cleared before the asset fetch so a slow setlist call cannot poison the
  // asset fetch's own timeout/abort signal.
  const setlistController = new AbortController();
  const setlistTimeout = setTimeout(() => setlistController.abort(), FETCH_TIMEOUT_MS);
  let setlistResponse;
  try {
    setlistResponse = await getVirtualLivesByRegionByIdSetlists({
      baseUrl: getMasterApiBaseUrl(),
      path: { region, id: String(virtualLiveId) },
      signal: setlistController.signal
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError")
      throw error(504, "Timeline request timed out");
    throw cause;
  } finally {
    clearTimeout(setlistTimeout);
  }
  if (setlistResponse.error) throw error(502, "Unable to load the Virtual Live setlist");

  const items = getObject(setlistResponse.data)?.items;
  const setlist = (Array.isArray(items) ? items : [])
    .map(getObject)
    .find((item) => getNumber(item?.id) === setlistId);
  const setlistType = getString(setlist?.virtualLiveSetlistType);
  if (!setlist || !setlistType || !TIMELINE_SETLIST_TYPES.has(setlistType)) {
    throw error(404, "Timeline setlist not found");
  }

  const bundleName = getString(setlist.assetbundleName);
  if (!bundleName || !/^[A-Za-z0-9_-]+$/.test(bundleName))
    throw error(404, "Timeline asset not found");
  const assetPath =
    setlistType === "mc"
      ? `virtual_live/mc/scenario/${bundleName}/${bundleName}.asset`
      : `virtual_live/mc/timeline/${bundleName}/${bundleName}.playable`;
  return { setlistType, bundleName, assetPath };
};

export const GET: RequestHandler = async (event) => {
  const { params, fetch, locals } = event;
  const region = params.region?.trim() ?? "";
  const virtualLiveId = parseRouteId(params.id);
  const setlistId = parseRouteId(params.setlistId);
  if (!isSupportedVirtualLiveRegion(region) || virtualLiveId === null || setlistId === null) {
    throw error(400, "Invalid timeline request");
  }

  const { setlistType, bundleName, assetPath } = await resolveTimelineAsset(
    region,
    virtualLiveId,
    setlistId
  );
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ASSET_FETCH_TIMEOUT_MS);

  const fetchAsset = async (): Promise<Response> =>
    fetch(getRemoteAssetEndpointURL(assetPath, region, getInternalRemoteAssetBaseUrl()), {
      signal: controller.signal,
      headers: { accept: "application/json" }
    });

  try {
    const response = await fetchAsset();
    if (response.status === 404) throw error(404, "Timeline asset not found");
    if (!response.ok) throw error(502, "Unable to load timeline asset");
    const payload = await readLimitedJson(response);
    const normalized =
      setlistType === "mc"
        ? normalizeVirtualLiveMCScenario(payload)
        : normalizeVirtualLiveTimeline(payload);
    const document = await enrichTimeline(
      normalized,
      getMasterApiBaseUrl(),
      region,
      bundleName,
      () => skipPageCache(locals)
    );
    return jsonForEdge(event, document, {
      headers: { "x-content-type-options": "nosniff" },
      offHeaders: { "cache-control": TIMELINE_CACHE_CONTROL }
    });
  } catch (cause) {
    if (cause instanceof VirtualLiveTimelineNormalizationError) {
      throw error(cause.code === "EVENT_LIMIT_EXCEEDED" ? 413 : 502, "Timeline data is malformed");
    }
    if (cause instanceof DOMException && cause.name === "AbortError")
      throw error(504, "Timeline request timed out");
    throw cause;
  } finally {
    clearTimeout(timeout);
  }
};
