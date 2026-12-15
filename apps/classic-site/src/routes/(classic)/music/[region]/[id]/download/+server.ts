// With `trim=1` the long version's leading `fillerSec` is cut from the tagged MP3 or WAV ("Skip
// beginning silence"); FLAC is sent whole, as the page says.
import { getMusicsByRegionByIdDetail } from "@platform/sekai-master-api-sdk";
import { GET as rebornGet } from "#content/routes/music/[region]/[id]/download/+server.js";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { parseMusicDetail } from "#content/lib/server/music-detail.js";
import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
import { trimTaggedAudioStart } from "#classic/music-audio-trim.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

const fetchFillerSec = async (region: string, musicId: string, url: URL): Promise<number> => {
  try {
    const response = await getMusicsByRegionByIdDetail({
      baseUrl: getMasterApiBaseUrl(),
      path: { region: normalizeRegion(region), id: musicId },
      query: { spoiler: readSpoilerQuery(url.searchParams) }
    });
    return response.error ? 0 : (parseMusicDetail(response.data)?.fillerSec ?? 0);
  } catch {
    return 0;
  }
};

export const GET: RequestHandler = async (event) => {
  const { url, params } = event;
  const format = url.searchParams.get("format") ?? "";
  const wantsTrim =
    url.searchParams.get("trim") === "1" &&
    url.searchParams.get("mode") !== "short" &&
    (format === "mp3" || format === "wav");
  // Reborn's handler does not read `trim`; the master API's music detail is cached by URL, so
  // the second read for the filler length costs little.
  const fillerSec = wantsTrim ? fetchFillerSec(params.region, params.id, url) : null;
  const response = await (rebornGet as unknown as (event: unknown) => Promise<Response>)(
    toRebornEvent(event)
  );
  const seconds = (await fillerSec) ?? 0;
  if (!response.ok || seconds <= 0) return response;

  const source = new Uint8Array(await response.arrayBuffer());
  const bytes = Uint8Array.from(trimTaggedAudioStart(source, format, seconds).bytes);
  const headers = new Headers(response.headers);
  headers.set("content-length", String(bytes.byteLength));
  return new Response(bytes, { status: response.status, headers });
};
