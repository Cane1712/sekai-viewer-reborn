import {
  cardStoryScenarioPath,
  characterProfileScenarioPath,
  eventStoryScenarioPath,
  mcAssetPath,
  num,
  objs,
  parseStoryKey,
  readingKey,
  storyPath,
  str,
  toSetlist,
  unitStoryScenarioPath,
  type Json,
  type MasterApi,
  type McFormat,
  type Region,
  type StoryKind,
  type StoryRef
} from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";

/** A chapter of the story source, for the chapter list and previous / next. */
export type StoryChapter = {
  readonly no: number;
  readonly title: string;
  readonly path: string;
  readonly readingKey: string;
};

/** What the story belongs to: an event, a card, a unit story chapter, a character or a virtual live. */
export type StorySource = {
  readonly kind: StoryKind;
  readonly id: number;
  /** The source's own name; null for a character (named by the view). */
  readonly title: string | null;
  /** The source's own layer, when it has one. */
  readonly href: string | null;
};

type Resolved = {
  readonly source: StorySource;
  readonly chapters: StoryChapter[];
  readonly no: number;
  readonly scenarioPath: string;
  /** A virtual live's MC part: its script's format and bundle (voices sit beside it). */
  readonly mc?: { readonly format: McFormat; readonly assetBundleName: string };
};

const chapterOf =
  (region: Region, kind: StoryKind, id: number) =>
  (no: number, title: string): StoryChapter => ({
    no,
    title,
    path: storyPath(region, { kind, id, no }),
    readingKey: readingKey({ kind, id, no })
  });

const notFound = (): never => error(404, "Not found");

const resolveEvent = async (
  api: MasterApi,
  region: Region,
  eventId: number,
  episodeNo: number
): Promise<Resolved> => {
  const [stories, event] = await Promise.all([
    api.get(`eventStories/${region}/list`, { event_id: eventId, page_size: 10 }),
    api.get(`events/${region}/${eventId}`)
  ]);
  const story = objs(stories.items).find((item) => num(item.eventId) === eventId);
  const bundle = str(story?.assetbundleName);
  if (story === undefined || bundle === null) return notFound();
  const episodes = objs(story.eventStoryEpisodes).sort(
    (a, b) => (num(a.episodeNo) ?? 0) - (num(b.episodeNo) ?? 0)
  );
  const episode = episodes.find((item) => num(item.episodeNo) === episodeNo);
  const scenarioId = str(episode?.scenarioId);
  if (scenarioId === null) return notFound();
  const chapter = chapterOf(region, "event", eventId);
  return {
    source: {
      kind: "event",
      id: eventId,
      title: str(event.name),
      href: `/event/${region}/${eventId}`
    },
    chapters: episodes.map((item) => chapter(num(item.episodeNo) ?? 0, str(item.title) ?? "")),
    no: episodeNo,
    scenarioPath: eventStoryScenarioPath(bundle, scenarioId)
  };
};

/**
 * The episodes of the card that card episode `episodeId` belongs to. An episode's ID is between
 * twice its card's ID minus 130 and twice its card's ID (checked on JP and EN data), so only the
 * cards in that range are asked for.
 */
const findCardEpisodes = async (
  api: MasterApi,
  region: Region,
  episodeId: number
): Promise<{ cardId: number; episodes: Json[] } | null> => {
  const from = Math.max(1, Math.ceil(episodeId / 2));
  const to = Math.floor((episodeId + 130) / 2);
  const candidates = Array.from({ length: to - from + 1 }, (_, index) => from + index);
  const batches = Array.from({ length: Math.ceil(candidates.length / 45) }, (_, index) =>
    candidates.slice(index * 45, index * 45 + 45)
  );
  const pages = await Promise.all(
    batches.map((ids) =>
      api.get(`cardEpisodes/${region}/list`, { card_id: ids.join(","), page_size: 100 })
    )
  );
  const items = pages.flatMap((page) => objs(page.items));
  const cardId = num(items.find((item) => num(item.id) === episodeId)?.cardId);
  return cardId === null
    ? null
    : { cardId, episodes: items.filter((item) => num(item.cardId) === cardId) };
};

const resolveCard = async (
  api: MasterApi,
  region: Region,
  ref: Extract<StoryRef, { kind: "card" }>
): Promise<Resolved> => {
  let cardId: number;
  let episodes: Json[];
  if ("cardEpisodeId" in ref) {
    const found = await findCardEpisodes(api, region, ref.cardEpisodeId);
    if (found === null) return notFound();
    ({ cardId, episodes } = found);
  } else {
    cardId = ref.cardId;
    episodes = objs(
      (await api.get(`cardEpisodes/${region}/list`, { card_id: cardId, page_size: 10 })).items
    );
  }
  episodes.sort((a, b) => (num(a.seq) ?? 0) - (num(b.seq) ?? 0));
  const part =
    "part" in ref ? ref.part : episodes.findIndex((item) => num(item.id) === ref.cardEpisodeId) + 1;
  const episode = episodes[part - 1];
  const scenarioId = str(episode?.scenarioId);
  if (episode === undefined || scenarioId === null) return notFound();
  const card = await api.get(`cards/${region}/${cardId}`);
  const bundle = str(episode.assetbundleName) ?? str(card.assetbundleName);
  if (bundle === null) return notFound();
  const chapter = chapterOf(region, "card", cardId);
  return {
    source: {
      kind: "card",
      id: cardId,
      title: str(card.prefix),
      href: `/card/${region}/${cardId}`
    },
    chapters: episodes.map((item, index) => chapter(index + 1, str(item.title) ?? "")),
    no: part,
    scenarioPath: cardStoryScenarioPath(bundle, scenarioId, region)
  };
};

const resolveUnit = async (
  api: MasterApi,
  region: Region,
  chapterId: number,
  episodeNo: number
): Promise<Resolved> => {
  const stories = await api.get(`unitStories/${region}/list`, { page_size: 100 });
  const unitChapter = objs(stories.items)
    .flatMap((story) => objs(story.chapters))
    .find((item) => num(item.id) === chapterId);
  const bundle = str(unitChapter?.assetbundleName);
  if (unitChapter === undefined || bundle === null) return notFound();
  const episodes = objs(unitChapter.episodes).sort(
    (a, b) => (num(a.episodeNo) ?? 0) - (num(b.episodeNo) ?? 0)
  );
  const episode = episodes.find((item) => num(item.episodeNo) === episodeNo);
  const scenarioId = str(episode?.scenarioId);
  if (scenarioId === null) return notFound();
  const chapter = chapterOf(region, "unit", chapterId);
  return {
    source: { kind: "unit", id: chapterId, title: str(unitChapter.title), href: null },
    chapters: episodes.map((item) =>
      chapter(
        num(item.episodeNo) ?? 0,
        [str(item.episodeNoLabel), str(item.title)]
          .filter((part, index, all) => part !== null && all.indexOf(part) === index)
          .join(" ")
      )
    ),
    no: episodeNo,
    scenarioPath: unitStoryScenarioPath(bundle, scenarioId)
  };
};

const resolveCharacter = async (
  api: MasterApi,
  region: Region,
  characterId: number
): Promise<Resolved> => {
  const profiles = await api.get(`characterProfiles/${region}/list`, { page_size: 100 });
  const profile = objs(profiles.items).find((item) => num(item.characterId) === characterId);
  const scenarioId = str(profile?.scenarioId);
  if (scenarioId === null) return notFound();
  return {
    source: { kind: "character", id: characterId, title: null, href: null },
    chapters: [chapterOf(region, "character", characterId)(1, "")],
    no: 1,
    scenarioPath: characterProfileScenarioPath(scenarioId)
  };
};

/** A virtual live's MC parts are its chapters, numbered in setlist order. */
const resolveLive = async (
  api: MasterApi,
  region: Region,
  liveId: number,
  part: number
): Promise<Resolved> => {
  const [live, setlists] = await Promise.all([
    api.get(`virtualLives/${region}/${liveId}`),
    api.get(`virtualLives/${region}/${liveId}/setlists`)
  ]);
  const parts = toSetlist(setlists.items).flatMap((entry) => (entry.mc ? [entry.mc] : []));
  const mc = parts[part - 1];
  if (mc === undefined) return notFound();
  const chapter = chapterOf(region, "live", liveId);
  return {
    source: { kind: "live", id: liveId, title: str(live.name), href: `/live/${region}/${liveId}` },
    chapters: parts.map((_, index) => chapter(index + 1, "")),
    no: part,
    scenarioPath: mcAssetPath(mc.format, mc.assetBundleName),
    mc
  };
};

const resolve = (api: MasterApi, region: Region, ref: StoryRef): Promise<Resolved> => {
  switch (ref.kind) {
    case "event":
      return resolveEvent(api, region, ref.eventId, ref.episodeNo);
    case "card":
      return resolveCard(api, region, ref);
    case "unit":
      return resolveUnit(api, region, ref.chapterId, ref.episodeNo);
    case "character":
      return resolveCharacter(api, region, ref.characterId);
    case "live":
      return resolveLive(api, region, ref.liveId, ref.part);
  }
};

/** A story chapter and its neighbours, for the reader layer and page. */
export const loadStory = async (api: MasterApi, region: Region, kind: string, key: string) => {
  const ref = parseStoryKey(kind, key);
  if (ref === null) return notFound();
  const resolved = await resolve(api, region, ref);
  const index = resolved.chapters.findIndex((chapter) => chapter.no === resolved.no);

  return {
    region,
    kind: ref.kind,
    source: resolved.source,
    chapters: resolved.chapters,
    chapter: resolved.chapters[index] ?? resolved.chapters[0],
    index: Math.max(0, index),
    /**
     * The scenario on the storage host, read by the browser: the host only serves browsers, so
     * the server does not fetch it.
     */
    scenarioPath: resolved.scenarioPath,
    mc: resolved.mc ?? null
  };
};

export type StoryData = Awaited<ReturnType<typeof loadStory>>;
