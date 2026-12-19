// How the Library applies what the search text means (`#lib/search/search-terms.ts`): each tab
// takes the terms its filters can express, and the words of the others stay text for its name
// search. The address keeps the text as typed; the tabs' own filters add to it.
import {
  cardAttributes,
  unitMembers,
  unitOfCharacter,
  type UnitCode
} from "@platform/sekai-domain";
import {
  interpretSearch,
  searchText,
  type SearchMeaning,
  type SearchTerm
} from "#lib/search/search-terms.js";
import type { LibraryCategory, LibraryQuery } from "./library-query.js";

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

/** The one unit `characters` all belong to, if they do. */
const unitOfAll = (characters: readonly number[]): UnitCode | null => {
  const units = unique(characters.map(unitOfCharacter));
  return units.length === 1 ? (units[0] ?? null) : null;
};

export type AppliedSearch = {
  readonly meaning: SearchMeaning;
  readonly applies: (term: SearchTerm) => boolean;
  /** The query to ask the API with: the tab's filters and the terms, the rest as text. */
  readonly query: LibraryQuery;
};

/** A tab's query with its search text read. */
export const applySearch = (query: LibraryQuery): AppliedSearch => {
  const meaning = interpretSearch(query.q);
  const ownCat = (term: SearchTerm): boolean => term.kind === "cat" && term.cat === query.cat;
  const namedUnit: UnitCode | null = meaning.units.length === 1 ? (meaning.units[0] ?? null) : null;
  const charactersUnit =
    meaning.units.length === 0 && meaning.characters.length > 0
      ? unitOfAll(meaning.characters)
      : null;
  const oneUnit: string | null = query.unit ?? namedUnit ?? charactersUnit;
  let applies: (term: SearchTerm) => boolean = ownCat;
  let next: LibraryQuery = query;
  switch (query.cat) {
    case "cards":
      applies = (term) =>
        ownCat(term) ||
        term.kind === "character" ||
        (term.kind === "unit" && meaning.units.length === 1) ||
        term.kind === "attr" ||
        term.kind === "rarity";
      next = {
        ...query,
        characters: unique([...query.characters, ...meaning.characters]),
        unit: query.unit ?? namedUnit,
        attr: query.attr ?? meaning.attr,
        rarity: query.rarity ?? meaning.rarity
      };
      break;
    case "songs":
    case "events":
      applies = (term) =>
        ownCat(term) ||
        (oneUnit !== null && (term.kind === "unit" || term.kind === "character")) ||
        (query.cat === "events" && term.kind === "attr");
      next = {
        ...query,
        unit: oneUnit,
        attr: query.cat === "events" ? (query.attr ?? meaning.attr) : query.attr
      };
      break;
    case "costumes":
    case "stamps": {
      const one = query.characters.length === 0 && meaning.characters.length === 1;
      const character = query.characters[0] ?? (one ? (meaning.characters[0] ?? null) : null);
      applies = (term) => ownCat(term) || (one && term.kind === "character");
      next = { ...query, characters: character === null ? [] : [character] };
      break;
    }
    default:
      break;
  }
  return { meaning, applies, query: { ...next, q: searchText(meaning, applies) } };
};

/** The sections of All. */
export type AllSectionKind = "cards" | "events" | "songs" | "live" | "costumes" | "stamps";

export type AllSearch = {
  readonly meaning: SearchMeaning;
  /** Tapped and named characters together. */
  readonly characters: readonly number[];
  /** Named units, and the units of the characters. */
  readonly units: readonly UnitCode[];
  readonly attr: string | null;
  readonly rarity: string | null;
  /** Whether any condition or text is set. */
  readonly blank: boolean;
  /** What All shows as applied (characters and attributes show in their pickers instead). */
  readonly applies: (term: SearchTerm) => boolean;
  /** The text a section searches names with. */
  readonly text: (section: AllSectionKind) => string;
  /** The characters costumes and stamps narrow to (a named unit's members too). */
  readonly people: readonly number[];
};

/** All's conditions: the tapped ones and those the text names. */
export const allSearch = (query: LibraryQuery): AllSearch => {
  const meaning = interpretSearch(query.q);
  const characters = unique([...query.characters, ...meaning.characters]);
  const units = unique([
    ...meaning.units,
    ...characters.map(unitOfCharacter).filter((unit): unit is UnitCode => unit !== null)
  ]);
  const attr =
    query.attr ?? (meaning.attr && cardAttributes.includes(meaning.attr) ? meaning.attr : null);
  const rarity = query.rarity ?? meaning.rarity;
  const people = unique([...characters, ...meaning.units.flatMap((unit) => unitMembers[unit])]);
  const named = (term: SearchTerm): boolean => term.kind === "character" || term.kind === "unit";
  const sectionApplies: Readonly<Record<AllSectionKind, (term: SearchTerm) => boolean>> = {
    cards: (term) => named(term) || term.kind === "attr" || term.kind === "rarity",
    events: (term) => named(term) || term.kind === "attr",
    songs: named,
    live: () => false,
    costumes: named,
    stamps: named
  };
  return {
    meaning,
    characters,
    units,
    attr,
    rarity,
    people,
    blank: characters.length === 0 && !attr && !query.q,
    applies: (term) => term.kind !== "cat",
    text: (section) => searchText(meaning, sectionApplies[section])
  };
};

/** The Library tab a search names, if it has one ("miku cards" → Cards). */
export const searchTab = (meaning: SearchMeaning): LibraryCategory | null => {
  const cat = meaning.cat;
  return cat === "fixtures" || cat === "materials" || cat === "news" ? null : cat;
};
