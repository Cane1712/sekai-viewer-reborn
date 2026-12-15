// MySekai character talks: joins, filters and script reading for the server loaders. Browser
// code may import the types.

/** Only the fields used. */
export interface RawMysekaiTalk {
  id: number;
  mysekaiGameCharacterUnitGroupId: number;
  mysekaiCharacterTalkConditionGroupId: number;
  assetbundleName: string;
  lua: string;
}

export type RawMysekaiCharacterUnitGroup = { id: number } & Record<string, number>;

export interface RawMysekaiTalkCondition {
  id: number;
  mysekaiCharacterTalkConditionType: string;
  mysekaiCharacterTalkConditionTypeValue: number;
}

export interface RawMysekaiTalkConditionGroup {
  id: number;
  groupId: number;
  mysekaiCharacterTalkConditionId: number;
}

export interface RawMysekaiFixture {
  id: number;
  name: string;
  assetbundleName: string;
  mysekaiFixtureType?: string;
  mysekaiSettableLayoutType?: string;
}

export interface RawGameCharacterUnit {
  id: number;
  gameCharacterId: number;
  unit: string;
}

export interface MysekaiTalkEntry {
  id: number;
  /** Character unit ids (1-56: unit members, then the virtual singers per unit). */
  unitIds: number[];
  /** Game character ids (1-26) of `unitIds`. */
  characterIds: number[];
  /** Units of `unitIds` (the virtual singers' supporting unit). */
  units: string[];
  fixtureId?: number;
  assetbundleName: string;
  lua: string;
}

export interface MysekaiFixtureEntry {
  id: number;
  name: string;
  /** Path on the JP asset server. */
  thumbnailPath: string;
}

export interface MysekaiTalkIndex {
  talks: MysekaiTalkEntry[];
  byId: Map<number, MysekaiTalkEntry>;
  fixtures: Map<number, MysekaiFixtureEntry>;
  /** Character unit id -> game character id and unit. */
  characterUnits: Map<number, { characterId: number; unit: string }>;
}

export type MysekaiFixtureFilter = "all" | "fixture" | "non-fixture";

export const mysekaiFixtureFilters: readonly MysekaiFixtureFilter[] = [
  "all",
  "fixture",
  "non-fixture"
];

export const isMysekaiFixtureFilter = (value: string): value is MysekaiFixtureFilter =>
  (mysekaiFixtureFilters as readonly string[]).includes(value);

/** Game characters 21-26 are the virtual singers, who appear once per supporting unit. */
export const isVirtualSingerCharacter = (characterId: number): boolean =>
  characterId > 20 && characterId < 27;

export const MYSEKAI_TALKS_PER_PAGE = 12;

/** Used when `gameCharacterUnits` is missing: ids above 26 are singer variants. */
const fallbackCharacterUnit = (unitId: number): { characterId: number; unit: string } | null => {
  if (unitId >= 1 && unitId <= 20) {
    const units = ["light_sound", "idol", "street", "theme_park", "school_refusal"];
    return { characterId: unitId, unit: units[Math.floor((unitId - 1) / 4)] ?? "" };
  }
  if (unitId >= 21 && unitId <= 26) return { characterId: unitId, unit: "piapro" };
  if (unitId >= 27 && unitId <= 56) {
    const units = ["light_sound", "idol", "street", "theme_park", "school_refusal"];
    return {
      characterId: Math.floor((unitId - 27) / 5) + 21,
      unit: units[(unitId - 27) % 5] ?? ""
    };
  }
  return null;
};

/** The fixture catalogue thumbnail (wallpaper and flooring show their texture swatch). */
export const mysekaiFixtureThumbnailPath = (fixture: RawMysekaiFixture): string =>
  fixture.mysekaiFixtureType === "surface_appearance" && fixture.mysekaiSettableLayoutType
    ? `mysekai/thumbnail/surface_appearance/${fixture.assetbundleName}/tex_${fixture.assetbundleName}_${fixture.mysekaiSettableLayoutType}_1.webp`
    : `mysekai/thumbnail/fixture/${fixture.assetbundleName}_1.webp`;

/**
 * Talks and character unit groups are required; without the condition tables or fixtures every
 * talk has no fixture.
 */
export const buildMysekaiTalkIndex = (tables: {
  talks: RawMysekaiTalk[];
  characterUnitGroups: RawMysekaiCharacterUnitGroup[];
  conditions?: RawMysekaiTalkCondition[] | null;
  conditionGroups?: RawMysekaiTalkConditionGroup[] | null;
  fixtures?: RawMysekaiFixture[] | null;
  gameCharacterUnits?: RawGameCharacterUnit[] | null;
}): MysekaiTalkIndex => {
  const characterUnits = new Map<number, { characterId: number; unit: string }>();
  for (const row of tables.gameCharacterUnits ?? []) {
    characterUnits.set(row.id, { characterId: row.gameCharacterId, unit: row.unit });
  }
  const characterUnit = (unitId: number) =>
    characterUnits.get(unitId) ?? fallbackCharacterUnit(unitId);
  if (characterUnits.size === 0) {
    for (let unitId = 1; unitId <= 56; unitId += 1) {
      const entry = fallbackCharacterUnit(unitId);
      if (entry) characterUnits.set(unitId, entry);
    }
  }

  const groups = new Map<number, number[]>();
  for (const group of tables.characterUnitGroups) {
    const ids: number[] = [];
    for (const [key, value] of Object.entries(group)) {
      if (key !== "id" && typeof value === "number" && value > 0) ids.push(value);
    }
    groups.set(group.id, ids);
  }

  // Fixture conditions -> condition group ids -> fixture.
  const fixtureRows = new Map<number, RawMysekaiFixture>();
  for (const fixture of tables.fixtures ?? []) fixtureRows.set(fixture.id, fixture);
  const fixtureByCondition = new Map<number, number>();
  for (const condition of tables.conditions ?? []) {
    if (
      condition.mysekaiCharacterTalkConditionType === "mysekai_fixture_id" &&
      fixtureRows.has(condition.mysekaiCharacterTalkConditionTypeValue)
    ) {
      fixtureByCondition.set(condition.id, condition.mysekaiCharacterTalkConditionTypeValue);
    }
  }
  const fixtureByGroup = new Map<number, number>();
  for (const group of tables.conditionGroups ?? []) {
    const fixtureId = fixtureByCondition.get(group.mysekaiCharacterTalkConditionId);
    if (fixtureId !== undefined) fixtureByGroup.set(group.groupId, fixtureId);
  }

  const fixtures = new Map<number, MysekaiFixtureEntry>();
  const talks = tables.talks.map((talk): MysekaiTalkEntry => {
    const unitIds = groups.get(talk.mysekaiGameCharacterUnitGroupId) ?? [];
    const characterIds: number[] = [];
    const units: string[] = [];
    for (const unitId of unitIds) {
      const entry = characterUnit(unitId);
      if (!entry) continue;
      characterIds.push(entry.characterId);
      units.push(entry.unit);
    }
    const fixtureId = fixtureByGroup.get(talk.mysekaiCharacterTalkConditionGroupId);
    const fixture = fixtureId === undefined ? undefined : fixtureRows.get(fixtureId);
    if (fixture && !fixtures.has(fixture.id)) {
      fixtures.set(fixture.id, {
        id: fixture.id,
        name: fixture.name,
        thumbnailPath: mysekaiFixtureThumbnailPath(fixture)
      });
    }
    return {
      id: talk.id,
      unitIds,
      characterIds,
      units,
      fixtureId: fixture?.id,
      assetbundleName: talk.assetbundleName,
      lua: talk.lua
    };
  });

  return {
    talks,
    byId: new Map(talks.map((talk) => [talk.id, talk])),
    fixtures,
    characterUnits
  };
};

export interface MysekaiTalkFilters {
  characters: number[];
  units: string[];
  fixture: MysekaiFixtureFilter;
}

/**
 * Nothing until a character is picked; a talk must include every picked character; the
 * supporting unit filter applies only while a virtual singer is picked and keeps talks with any
 * of the picked units.
 */
export const filterMysekaiTalks = (
  talks: readonly MysekaiTalkEntry[],
  filters: MysekaiTalkFilters
): MysekaiTalkEntry[] => {
  if (filters.characters.length === 0) return [];
  const unitFilter =
    filters.units.length > 0 && filters.characters.some(isVirtualSingerCharacter)
      ? new Set(filters.units)
      : null;
  return talks.filter((talk) => {
    if (filters.fixture === "fixture" && talk.fixtureId === undefined) return false;
    if (filters.fixture === "non-fixture" && talk.fixtureId !== undefined) return false;
    if (!filters.characters.every((id) => talk.characterIds.includes(id))) return false;
    return !unitFilter || talk.units.some((unit) => unitFilter.has(unit));
  });
};

export interface MysekaiScriptLine {
  label?: string;
  voiceFile?: string;
  /** The `Characters.X` name of the voice command. */
  voiceCharacter?: string;
  text: string;
}

export interface MysekaiScript {
  scenarioId?: string;
  lines: MysekaiScriptLine[];
}

/** The text between the first quote and the next `")`. */
const singleArgument = (line: string): string | undefined => {
  const start = line.indexOf('"');
  if (start < 0) return undefined;
  const end = line.indexOf('")', start + 1);
  return end > start + 1 ? line.slice(start + 1, end) : undefined;
};

/** The n-th double-quoted string of a line (arguments without embedded quotes). */
const quotedString = (line: string, index: number): string | undefined => {
  const pieces = line.split('"');
  const value = pieces[index * 2 + 1];
  return value && pieces.length > index * 2 + 2 ? value : undefined;
};

/** Reads a talk's Lua script: one line per `wait_click()` section. */
export const parseMysekaiScript = (source: string): MysekaiScript => {
  const script: MysekaiScript = { lines: [] };
  const marker = "シナリオID";
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("--") && line.includes(marker)) {
      const value = line.slice(line.indexOf(marker) + marker.length).trim();
      script.scenarioId = (value.startsWith(":") ? value.slice(1) : value).trim() || undefined;
      break;
    }
  }

  for (const section of source.split("wait_click()")) {
    const entry: Partial<MysekaiScriptLine> = {};
    for (const raw of section.split("\n")) {
      const line = raw.trim();
      if (line.startsWith("label(")) {
        entry.label = singleArgument(line);
      } else if (line.startsWith("voice(")) {
        entry.voiceFile = quotedString(line, 1);
        const characters = line.indexOf("Characters.");
        if (characters >= 0) {
          const name = line.slice(characters + "Characters.".length);
          const end = name.indexOf(")");
          entry.voiceCharacter = (end >= 0 ? name.slice(0, end) : name).trim();
        }
      } else if (line.startsWith("text(")) {
        const text = singleArgument(line);
        if (text) entry.text = text.split("\\n").join("\n");
      }
    }
    if (entry.text) {
      script.lines.push({
        label: entry.label,
        voiceFile: entry.voiceFile,
        voiceCharacter: entry.voiceCharacter,
        text: entry.text
      });
    }
  }
  return script;
};

const virtualSingerFolderNames: Record<string, string> = {
  "21": "miku",
  "22": "rin",
  "23": "len",
  "24": "luka",
  "25": "meiko",
  "26": "kaito"
};

const isDigits = (value: string | undefined): value is string =>
  value !== undefined && value.length > 0 && [...value].every((char) => char >= "0" && char <= "9");

/**
 * Candidate voice paths of one line on the JP asset server. Part voices live in a folder per
 * singer and supporting unit, with the `piapro` folder as the fallback.
 */
export const mysekaiVoicePaths = (
  voiceFile: string | undefined,
  scenarioId: string | undefined,
  speakerUnit: string | undefined
): string[] => {
  if (!voiceFile || !scenarioId) return [];
  if (!voiceFile.startsWith("partvoice_")) {
    return [`mysekai/talk/voice/${scenarioId}/${voiceFile}.mp3`];
  }
  // partvoice_[<word>_]<part>_<character>_<variant>
  const parts = voiceFile.slice("partvoice_".length).split("_");
  if (parts.length > 0 && !isDigits(parts[0])) parts.shift();
  const [part, characterRaw, ...variantParts] = parts;
  if (!isDigits(part) || !isDigits(characterRaw) || variantParts.length === 0) return [];
  const variant = variantParts.join("_");
  const fileName = `partvoice_mysekai_${part}_${characterRaw}_${variant}`;
  const characterNumber = String(Number(characterRaw));
  const folderName = virtualSingerFolderNames[characterNumber] ?? characterNumber;
  const folder = (unit: string) =>
    `mysekai/talk/part_voice/mysekai_part_voice_v2_${characterNumber}${folderName}_${unit}/${fileName}.mp3`;
  const primary = folder(speakerUnit || "light_sound");
  const fallback = folder("piapro");
  return primary === fallback ? [primary] : [primary, fallback];
};

/** Page numbers to show (first, last, and the current page with one neighbour each side). */
export const mysekaiPageNumbers = (page: number, totalPages: number): (number | null)[] => {
  const shown = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const pages: (number | null)[] = [];
  let previous = 0;
  for (let current = 1; current <= totalPages; current += 1) {
    if (!shown.has(current)) continue;
    if (current - previous > 1) pages.push(null);
    pages.push(current);
    previous = current;
  }
  return pages;
};

export const mysekaiChibiPath = (unitId: number): string | null =>
  Number.isInteger(unitId) && unitId >= 1 && unitId <= 56 ? `chibi/${unitId}.webp` : null;

export interface MysekaiTalkCard {
  id: number;
  href: string;
  chibis: { unitId: number; name: string; url: string | null }[];
  firstText?: string;
  fixture?: { id: number; name: string; thumbnailUrl: string; href: string | null };
}

export interface MysekaiTalkSelectorView {
  available: boolean;
  characters: {
    id: number;
    name: string;
    avatarUrl: string | null;
    href: string;
    selected: boolean;
  }[];
  showUnitFilter: boolean;
  units: { unit: string; name: string; logoUrl: string | null; href: string; selected: boolean }[];
  unitSelectAllHref: string;
  unitClearHref: string;
  clearHref: string;
  fixtureFilters: { value: MysekaiFixtureFilter; href: string; selected: boolean }[];
  page: number;
  pages: { page: number | null; href: string | null }[];
  talks: MysekaiTalkCard[];
}

export interface MysekaiTalkReaderView {
  id: number;
  fixture?: { id: number; name: string; thumbnailUrl: string; href: string | null };
  lines: {
    unitId: number;
    chibiUrl: string | null;
    name?: string;
    text: string;
    voiceUrls: string[];
  }[];
}
