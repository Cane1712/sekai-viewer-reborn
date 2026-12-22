// Addresses of the old Reborn tools site (tracker, music recommender) and Media Lab (stories,
// Live2D and chibi models). Their hosts send visitors to the same path on Neo, so each path leads
// on to what Neo has instead of it. The old content site's list pages: `legacy-routes.ts`.
import {
  isCharacterId,
  isRegion,
  num,
  objs,
  storyPath,
  str,
  type MasterApi,
  type Region
} from "@platform/sekai-domain";
import { assetCharacterId } from "#lib/views/model/model-list.js";
import { optional } from "./api.js";
import { findHeroEvent, latestEvents } from "./loaders/hero-event.js";

const positive = (value: string | null | undefined): number | null =>
  value && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null;

export type EventTab = "rank" | "pick";

/** An event's tab: a tracker address that names its event. Null without a valid ID. */
export const oldTrackerHref = (region: Region, eventId: string | null): string | null => {
  const id = positive(eventId);
  return id === null ? null : `/event/${region}/${id}?tab=rank`;
};

/** The tab of the event running now, or the latest one; Now when there is none to name. */
export const currentEventHref = async (
  api: MasterApi,
  region: Region,
  tab: EventTab,
  now = Date.now()
): Promise<string> => {
  const events = await optional(() => latestEvents(api, region));
  const { current, latest } = findHeroEvent(events ?? [], now);
  const event = current ?? latest;
  return event ? `/event/${region}/${event.id}?tab=${tab}` : `/?region=${region}`;
};

/** A Live2D or chibi model, on its character's model viewer; other characters lead to Characters. */
export const oldModelHref = (kind: "live2d" | "chibi", name: string): string => {
  const id = assetCharacterId(name);
  return id === null
    ? "/characters"
    : `/model/character-${id}?${new URLSearchParams({ kind, costume: name }).toString()}`;
};

/** Where Neo lists the stories of an old story type. */
export const oldStoryListHref = (storyType?: string): string => {
  if (storyType === "event") return "/library?cat=events";
  if (storyType === "card") return "/library?cat=cards";
  return "/characters?tab=story";
};

/** `<unit>-<chapterNo>-<episodeNo>`: Neo names a unit story chapter by its ID. */
const unitStoryHref = async (
  api: MasterApi,
  region: Region,
  storyId: string
): Promise<string | null> => {
  const match = /^([a-z_]+)-(\d{1,4})-(\d{1,4})$/.exec(storyId);
  if (match === null) return null;
  const [, unit, chapterNo, episodeNo] = match;
  const stories = await optional(() => api.get(`unitStories/${region}/list`, { page_size: 100 }));
  const chapter = objs(stories?.items)
    .filter((story) => str(story.unit) === unit)
    .flatMap((story) => objs(story.chapters))
    .find((item) => num(item.chapterNo) === Number(chapterNo));
  const id = num(chapter?.id);
  return id === null ? null : storyPath(region, { kind: "unit", id, no: Number(episodeNo) });
};

/** An old story's reader page; a story Neo does not have leads to the lists. */
export const oldStoryHref = async (
  api: MasterApi,
  params: { readonly region: string; readonly storyType: string; readonly storyId: string }
): Promise<string> => {
  const { region, storyType, storyId } = params;
  const list = oldStoryListHref(storyType);
  if (!isRegion(region)) return list;
  switch (storyType) {
    case "event": {
      const [event, episode, ...rest] = storyId.split("-").map(positive);
      return event && episode && rest.length === 0
        ? storyPath(region, { kind: "event", id: event, no: episode })
        : list;
    }
    case "card":
      return positive(storyId) === null ? list : `/story/${region}/card/${storyId}`;
    case "character":
    case "profile": {
      const id = positive(storyId);
      return id !== null && isCharacterId(id)
        ? storyPath(region, { kind: "character", id, no: 1 })
        : list;
    }
    case "unit":
      return (await unitStoryHref(api, region, storyId)) ?? list;
    default:
      return list;
  }
};
