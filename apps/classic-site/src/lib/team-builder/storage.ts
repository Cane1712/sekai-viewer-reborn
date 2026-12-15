import type { SavedTeam, TeamCardState } from "./types.js";

/** The original viewer's localStorage key, so teams saved there still load. */
export const LOCAL_TEAMS_KEY = "team-build-array";

/**
 * Every method returns the full list after the change, so the dialogs re-render from one
 * source. Indexes are positions in that list.
 */
export interface TeamStorage {
  /** The location id shown in the storage radio group. */
  readonly location: string;
  /** Null for no limit. */
  readonly capacity: number | null;
  load(): Promise<SavedTeam[]>;
  save(entry: SavedTeam): Promise<SavedTeam[]>;
  replace(index: number, entry: SavedTeam): Promise<SavedTeam[]>;
  rename(index: number, name: string): Promise<SavedTeam[]>;
  remove(index: number): Promise<SavedTeam[]>;
  exportText(): Promise<string>;
  /** Accepts one entry or a list; rejects text that holds no valid team. */
  importText(text: string): Promise<SavedTeam[]>;
}

export type KeyValueArea = Pick<Storage, "getItem" | "setItem">;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isCount = (value: unknown, min: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min;

const readState = (value: unknown): TeamCardState | null => {
  if (!isRecord(value) || !isCount(value.cardId, 1) || !isCount(value.level, 1)) return null;
  const state: Partial<TeamCardState> & Record<string, unknown> = {
    cardId: value.cardId,
    level: value.level,
    masterRank: isCount(value.masterRank, 0) ? value.masterRank : 0,
    skillLevel: isCount(value.skillLevel, 1) ? value.skillLevel : 1,
    trained: value.trained === true
  };
  // Entries from older versions lack these; `migrateSavedTeam` fills them from the card.
  if (typeof value.story1Unlock === "boolean") state.story1Unlock = value.story1Unlock;
  if (typeof value.story2Unlock === "boolean") state.story2Unlock = value.story2Unlock;
  if (typeof value.trainable === "boolean") state.trainable = value.trainable;
  return state as TeamCardState;
};

/** Untrusted JSON; cards and states must line up, five at most. */
export const readSavedTeam = (value: unknown): SavedTeam | null => {
  if (!isRecord(value) || !Array.isArray(value.teamCards) || !Array.isArray(value.teamCardsStates))
    return null;
  const cards = value.teamCards;
  const states = value.teamCardsStates.map(readState);
  if (
    cards.length === 0 ||
    cards.length > 5 ||
    cards.length !== states.length ||
    states.some((state, index) => state === null || state.cardId !== cards[index]) ||
    new Set(cards).size !== cards.length
  )
    return null;
  const entry: SavedTeam = {
    teamCards: [...(cards as number[])],
    teamCardsStates: states as TeamCardState[],
    teamTotalPower:
      typeof value.teamTotalPower === "number" && Number.isFinite(value.teamTotalPower)
        ? value.teamTotalPower
        : 0
  };
  if (typeof value.name === "string" && value.name.trim() !== "") entry.name = value.name.trim();
  return entry;
};

export const readSavedTeams = (value: unknown): SavedTeam[] =>
  (Array.isArray(value) ? value : [value])
    .map(readSavedTeam)
    .filter((entry): entry is SavedTeam => entry !== null);

const NAME_MAX_LENGTH = 60;

/** The browser's localStorage, or null where reading it is refused or it does not exist. */
export const browserLocalStorage = (): KeyValueArea | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

/** The whole list as JSON under one key, in the original viewer's format. */
export const createLocalTeamStorage = (
  area: KeyValueArea | null,
  key: string = LOCAL_TEAMS_KEY
): TeamStorage => {
  const read = (): SavedTeam[] => {
    try {
      return readSavedTeams(JSON.parse(area?.getItem(key) ?? "[]"));
    } catch {
      return [];
    }
  };
  /** Without storage (blocked or absent) a change fails instead of seeming to succeed. */
  const write = (teams: SavedTeam[]): SavedTeam[] => {
    if (!area) throw new Error("No storage");
    area.setItem(key, JSON.stringify(teams));
    return teams;
  };
  const inRange = (teams: SavedTeam[], index: number): boolean =>
    Number.isInteger(index) && index >= 0 && index < teams.length;

  return {
    location: "local",
    capacity: null,
    load: async () => read(),
    save: async (entry) => {
      const valid = readSavedTeam(entry);
      if (!valid) throw new Error("Invalid team entry");
      return write([...read(), valid]);
    },
    replace: async (index, entry) => {
      const teams = read();
      const valid = readSavedTeam(entry);
      if (!valid || !inRange(teams, index)) throw new Error("Invalid team entry");
      // Replacing keeps the entry's name unless the new data carries one.
      const name = valid.name ?? teams[index].name;
      teams[index] = name ? { ...valid, name } : valid;
      return write(teams);
    },
    rename: async (index, name) => {
      const teams = read();
      if (!inRange(teams, index)) throw new Error("Invalid team entry");
      const trimmed = name.trim().slice(0, NAME_MAX_LENGTH);
      const renamed: SavedTeam = { ...teams[index] };
      if (trimmed === "") delete renamed.name;
      else renamed.name = trimmed;
      teams[index] = renamed;
      return write(teams);
    },
    remove: async (index) => {
      const teams = read();
      if (!inRange(teams, index)) throw new Error("Invalid team entry");
      teams.splice(index, 1);
      return write(teams);
    },
    exportText: async () => JSON.stringify(read(), null, 2),
    importText: async (text) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error("Invalid team text");
      }
      const entries = readSavedTeams(parsed);
      if (entries.length === 0) throw new Error("Invalid team text");
      return write([...read(), ...entries]);
    }
  };
};
