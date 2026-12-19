// What the Library's tabs remember while the visitor moves between them. The conditions a
// visitor narrows by (characters, attribute, unit, text) are shared: a tab opens with the ones
// in force that it takes. Everything else a tab offers (sort, rarity, type, running now, the
// MySekai and news filters) is the tab's own and comes back as it was left. The page number is
// never kept.
import { isExtraCategory, searchableExtraCategories } from "../extra/extra-query.js";
import {
  categoryFilters,
  isLibraryCategory,
  parseCharacters,
  searchableCategories,
  type LibraryTab
} from "./library-query.js";
import type { ExtraCategory } from "../extra/extra-query.js";

export type Tab = LibraryTab | ExtraCategory;

/** The conditions every tab shares, in their URL form. */
export type SharedConditions = {
  readonly characters: readonly number[];
  readonly attr: string | null;
  readonly unit: string | null;
  readonly q: string;
};

export type LibraryMemory = {
  readonly shared: SharedConditions;
  /** Each tab's own parameters as it was left, without the shared ones and the page. */
  readonly tabs: Readonly<Partial<Record<Tab, string>>>;
};

export const emptyMemory: LibraryMemory = {
  shared: { characters: [], attr: null, unit: null, q: "" },
  tabs: {}
};

const SHARED_PARAMS = ["c", "attr", "unit", "q"] as const;

/** How a tab takes the shared conditions. */
const takes = (tab: Tab) => {
  if (isExtraCategory(tab)) {
    return { characters: "none", attr: false, unit: false, q: searchableExtraCategories.has(tab) };
  }
  if (tab === "all") return { characters: "many", attr: true, unit: false, q: true } as const;
  const filters = categoryFilters[tab];
  return {
    // Cards list several characters; the other lists show one.
    characters: !filters.includes("character") ? "none" : tab === "cards" ? "many" : "one",
    attr: filters.includes("attr"),
    unit: filters.includes("unit"),
    q: searchableCategories.has(tab)
  } as const;
};

/** The tab an address shows. */
export const tabOfParams = (params: URLSearchParams): Tab => {
  const cat = params.get("cat");
  return isExtraCategory(cat) || isLibraryCategory(cat) ? cat : "all";
};

/** The memory after visiting `params`: its tab's own parameters and the conditions it shows. */
export const rememberVisit = (memory: LibraryMemory, params: URLSearchParams): LibraryMemory => {
  const tab = tabOfParams(params);
  const own = new URLSearchParams(params);
  for (const name of [...SHARED_PARAMS, "cat", "page", "region"]) own.delete(name);
  const take = takes(tab);
  const characters = parseCharacters(params.get("c"));
  const shared: SharedConditions = {
    characters:
      take.characters === "none" ||
      // A one-character list leaves several characters chosen elsewhere as they were.
      (take.characters === "one" && characters.length === 0 && memory.shared.characters.length > 1)
        ? memory.shared.characters
        : characters,
    attr: take.attr ? params.get("attr") : memory.shared.attr,
    unit: take.unit ? params.get("unit") : memory.shared.unit,
    q: take.q ? (params.get("q") ?? "").trim() : memory.shared.q
  };
  return { shared, tabs: { ...memory.tabs, [tab]: own.toString() } };
};

/** The address of `tab`: its own parameters as left, with the shared conditions it takes. */
export const rememberedTabHref = (tab: Tab, memory: LibraryMemory): string => {
  const params = new URLSearchParams(memory.tabs[tab] ?? "");
  if (tab !== "all") params.set("cat", tab);
  const take = takes(tab);
  const { characters, attr, unit, q } = memory.shared;
  if (take.characters === "many" && characters.length > 0) params.set("c", characters.join(","));
  if (take.characters === "one" && characters.length === 1) params.set("c", String(characters[0]));
  if (take.attr && attr) params.set("attr", attr);
  if (take.unit && unit) params.set("unit", unit);
  if (take.q && q) params.set("q", q);
  // `cat` first, as the rest of the Library writes it.
  const ordered = new URLSearchParams();
  const cat = params.get("cat");
  if (cat) ordered.set("cat", cat);
  for (const [name, value] of params) if (name !== "cat") ordered.append(name, value);
  const search = ordered.toString();
  return search ? `/library?${search}` : "/library";
};
