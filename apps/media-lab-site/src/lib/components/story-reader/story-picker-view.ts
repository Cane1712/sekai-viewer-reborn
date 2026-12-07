/**
 * View types and pure helpers shared by the story picker components: the
 * payload shapes of the picker API, the client-side search filters of the
 * non-paginated pickers, and the small selection / sort / filter-count rules.
 */

export interface StoryCatalogItem {
  storyId: string;
  label: string;
  sublabel?: string;
}

export interface StoryCatalogGroup {
  key: string;
  label: string;
  items: StoryCatalogItem[];
  eventType?: string | null;
}

export interface StoryCharacterEntry {
  characterId: number;
  storyId: string;
  name: string | null;
  avatarUrl: string | null;
  /** Unit slug from `gameCharacters`; `null` when unknown. */
  unit?: string | null;
}

/** Units in the game's order; also limits the groups to slugs `UnitIconBadge` supports. */
export const storyCharacterUnits = [
  "light_sound",
  "idol",
  "street",
  "theme_park",
  "school_refusal",
  "piapro"
] as const;

export type StoryCharacterUnit = (typeof storyCharacterUnits)[number];

/** One unit section of the character picker; `unit` is `null` for the rest. */
export interface StoryCharacterUnitGroup {
  unit: StoryCharacterUnit | null;
  characters: StoryCharacterEntry[];
}

const isStoryCharacterUnit = (unit: string | null | undefined): unit is StoryCharacterUnit =>
  (storyCharacterUnits as readonly (string | null | undefined)[]).includes(unit);

/**
 * Groups characters by unit in the game's unit order, keeping their order
 * inside each unit. Units without a member are left out; characters without
 * a known unit form a final group with `unit: null`.
 */
export const groupStoryCharactersByUnit = (
  characters: StoryCharacterEntry[]
): StoryCharacterUnitGroup[] => {
  const groups: StoryCharacterUnitGroup[] = storyCharacterUnits.map((unit) => ({
    unit,
    characters: characters.filter((character) => character.unit === unit)
  }));
  groups.push({
    unit: null,
    characters: characters.filter((character) => !isStoryCharacterUnit(character.unit))
  });
  return groups.filter((group) => group.characters.length > 0);
};

export interface StoryCardEpisodeLink {
  storyId: string;
  label: string;
}

/** One card row of the paginated card picker. */
export interface StoryCardEntry {
  cardId: number;
  cardName: string;
  characterId?: number;
  characterName?: string;
  unit?: string;
  /** Support unit of a Virtual Singer card. */
  supportUnit?: string;
  /** Landscape card art; trained art for trained-only cards. */
  normalArt: StoryCardArt | null;
  /** Trained landscape art of a 3★/4★ card. */
  trainedArt: StoryCardArt | null;
  attr?: string;
  rarityType?: string;
  initialSpecialTrainingStatus?: string;
  episodes: StoryCardEpisodeLink[];
}

export interface StoryCardArt {
  src: string;
  fallbackSrc: string | null;
}

export interface StoryAreaTalkView {
  storyId: string;
  scenarioId?: string;
  scriptId?: string;
  characterIds: number[];
}

export interface StoryAreaEntry {
  areaId: number;
  name: string | null;
  subName?: string;
  thumbnailUrl: string | null;
  talks: StoryAreaTalkView[];
}

export interface StoryUnitEpisodeCardView {
  storyId: string;
  title: string;
  sublabel?: string;
  bannerUrl: string;
}

export interface StoryUnitEpisodeGroupView {
  groupId: number;
  categoryUnit: string;
  outline?: string;
  episodes: StoryUnitEpisodeCardView[];
}

export interface StoryUnitCatalogView {
  unit: string;
  unitName: string;
  groups: StoryUnitEpisodeGroupView[];
}

export interface StoryEventCardView {
  eventId: number;
  name: string;
  eventType: string | null;
  unit: string | null;
  startAt: number | null;
  endAt: number | null;
  bannerUrl: string | null;
  /** Tried when the banner fails to load. */
  logoUrl: string | null;
}

export interface StoryEventEpisodeView {
  storyId: string;
  label: string;
  sublabel: string;
  bannerUrl: string | null;
}

export interface StoryUnitOption {
  value: string;
  label: string;
}

export type SortOrder = "desc" | "asc";

/** Opens a story: plain clicks may be taken over by the reader-mode dialog. */
export type StoryOpener = (event: MouseEvent, storyId: string) => void;

const matches = (text: string | undefined | null, query: string): boolean =>
  (text ?? "").toLowerCase().includes(query);

/** Keeps the items whose label or story id matches; drops emptied groups. */
export const filterStoryGroups = (
  groups: StoryCatalogGroup[],
  query: string
): StoryCatalogGroup[] => {
  if (!query) return groups;
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => matches(item.label, query) || matches(item.storyId, query)
      )
    }))
    .filter((group) => group.items.length > 0);
};

export const filterStoryCharacters = (
  characters: StoryCharacterEntry[],
  query: string
): StoryCharacterEntry[] =>
  query
    ? characters.filter(
        (character) => matches(character.name, query) || matches(character.storyId, query)
      )
    : characters;

const areaMatches = (area: StoryAreaEntry, query: string): boolean =>
  matches(area.name, query) || matches(area.subName, query) || matches(String(area.areaId), query);

/** Keeps matching talks; an area that matches by its own name / id keeps all of them. */
export const filterStoryAreas = (areas: StoryAreaEntry[], query: string): StoryAreaEntry[] => {
  if (!query) return areas;
  return areas
    .map((area) => {
      // An area that matches by itself keeps all of its talks.
      if (areaMatches(area, query)) return area;
      return {
        ...area,
        talks: area.talks.filter(
          (talk) =>
            matches(talk.scriptId, query) ||
            matches(talk.scenarioId, query) ||
            matches(talk.storyId, query)
        )
      };
    })
    .filter((area) => area.talks.length > 0 || areaMatches(area, query));
};

const unitMatches = (unit: StoryUnitCatalogView, query: string): boolean =>
  matches(unit.unitName, query) || matches(unit.unit, query);

/** Keeps matching episodes; a unit that matches by its own name / slug keeps all of them. */
export const filterStoryUnits = (
  units: StoryUnitCatalogView[],
  query: string
): StoryUnitCatalogView[] => {
  if (!query) return units;
  return units
    .map((unit) => {
      if (unitMatches(unit, query)) return unit;
      return {
        ...unit,
        groups: unit.groups
          .map((group) => ({
            ...group,
            episodes: group.episodes.filter(
              (episode) => matches(episode.title, query) || matches(episode.storyId, query)
            )
          }))
          .filter((group) => group.episodes.length > 0)
      };
    })
    .filter((unit) => unit.groups.length > 0 || unitMatches(unit, query));
};

/**
 * The entry to show: the stored choice while it is in the list, otherwise
 * the first entry. The stored choice is kept, so clearing a search that hid
 * it brings it back.
 */
export const pickSelectedOrFirst = <T, K>(
  list: readonly T[],
  keyOf: (entry: T) => K,
  selected: K | null
): T | null => list.find((entry) => keyOf(entry) === selected) ?? list[0] ?? null;

/** A new sort field starts descending; the active field flips its order. */
export const nextSortState = <F extends string>(
  current: { by: F; order: SortOrder },
  target: F
): { by: F; order: SortOrder } => {
  if (current.by !== target) return { by: target, order: "desc" };
  return { by: target, order: current.order === "desc" ? "asc" : "desc" };
};

export interface CardFilterState {
  units: string[];
  characters: string[];
  skills: string[];
  types: string[];
  attrs: string[];
  rarities: string[];
  supportUnits: string[];
  has3dmvCutIn: boolean;
  showUnreleased: boolean;
}

export const emptyCardFilters = (): CardFilterState => ({
  units: [],
  characters: [],
  skills: [],
  types: [],
  attrs: [],
  rarities: [],
  supportUnits: [],
  has3dmvCutIn: false,
  showUnreleased: true
});

export const copyCardFilters = (filters: CardFilterState): CardFilterState => ({
  units: [...filters.units],
  characters: [...filters.characters],
  skills: [...filters.skills],
  types: [...filters.types],
  attrs: [...filters.attrs],
  rarities: [...filters.rarities],
  supportUnits: [...filters.supportUnits],
  has3dmvCutIn: filters.has3dmvCutIn,
  showUnreleased: filters.showUnreleased
});

/**
 * Number of chosen filter values: one per selected option, plus one each
 * for the 3DMV cut-in switch and for hiding unreleased cards.
 */
export const countActiveCardFilters = (filters: CardFilterState): number =>
  filters.units.length +
  filters.characters.length +
  filters.skills.length +
  filters.types.length +
  filters.attrs.length +
  filters.rarities.length +
  filters.supportUnits.length +
  (filters.has3dmvCutIn ? 1 : 0) +
  (filters.showUnreleased ? 0 : 1);

export const toggleValue = (values: string[], value: string): string[] =>
  values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];

/** Total number of stories in grouped lists (units' episodes, areas' talks, …). */
export const sumBy = <T>(list: readonly T[], count: (entry: T) => number): number =>
  list.reduce((sum, entry) => sum + count(entry), 0);

/** Localized texts of the story picker, resolved by the route page. */
export interface StoryPickerLabels {
  storyReader: string;
  breadcrumb: string;
  search: string;
  loading: string;
  loadFailed: string;
  empty: string;
  noMatch: string;
  open: string;
  backToEvents: string;
  sortBy: string;
  sortAscending: string;
  sortDescending: string;
  areas: string;
  filterEventType: string;
  eventTypeAll: string;
  eventTypeMarathon: string;
  eventTypeCheerfulCarnival: string;
  eventTypeWorldBloom: string;
  sortByStartAt: string;
  sortById: string;
  cardSortByReleaseAt: string;
  cardSortById: string;
  filterUnit: string;
  mixedUnit: string;
  filterOpen: string;
  filterApply: string;
  filterClear: string;
  filterSkill: string;
  filterCardType: string;
  filterAttr: string;
  filterRarity: string;
  filterSupportUnit: string;
  filter3dmvCutIn: string;
  showUnreleased: string;
  filterCharacter: string;
  loadMoreHint: string;
  loadMoreHintTouch: string;
  loadingMore: string;
  listEnd: string;
  retry: string;
  modeDialogTitle: string;
  textMode: string;
  textModeDescription: string;
  playerMode: string;
  playerModeDescription: string;
  rememberChoice: string;
  cancel: string;
  otherCharacters: string;
  regionName: (region: string) => string;
  episodeNumber: (episodeNo: string) => string;
  storyCount: (count: number) => string;
  eventCount: (count: number) => string;
  /** Short event period (`12/06 – 12/13`) from millisecond timestamps; null unless both are dates. */
  eventPeriod: (startAt: number | null, endAt: number | null) => string | null;
  cardCount: (count: number) => string;
  episodeCount: (count: number) => string;
  characterCount: (count: number) => string;
}

/**
 * Episode eyebrow of a unit episode: a bare episode number reads like the
 * event rows ("Episode 3"); a real in-game label stays as it is.
 */
export const episodeEyebrow = (
  label: string | undefined,
  formatNumber: (episodeNo: string) => string
): string | undefined => (label && /^\d+$/.test(label) ? formatNumber(label) : label);

/** The muted line under a picker heading: region, plus a count when one is known. */
export const pickerMetaLine = (region: string, count: string | null): string =>
  count ? `${region} · ${count}` : region;
