// A search term's name in the reader's language, for its chip.
import { attrName, characterName, unitName } from "#lib/content-labels.js";
import type { NeoText } from "#lib/i18n/runtime.js";
import type { SearchKind, SearchTerm } from "./search-terms.js";

const kindKeys: Readonly<Record<SearchKind, string>> = {
  cards: "library.cat.cards",
  songs: "library.cat.songs",
  events: "library.cat.events",
  gacha: "library.cat.gacha",
  live: "library.cat.live",
  costumes: "library.cat.costumes",
  honors: "library.cat.honors",
  stamps: "library.cat.stamps",
  comics: "library.cat.comics",
  fixtures: "mysekai.cat.fixtures",
  materials: "mysekai.cat.materials",
  news: "news.cat"
};

export const termLabel = (text: NeoText, term: SearchTerm): string => {
  switch (term.kind) {
    case "character":
      return term.ids.map((id) => characterName(text, id)).join(" · ");
    case "unit":
      return unitName(text, term.unit);
    case "cat":
      return text.t(kindKeys[term.cat]);
    case "attr":
      return attrName(text, term.attr);
    case "rarity":
      return term.rarity === "rarity_birthday"
        ? text.t("content.rarity.birthday")
        : `${term.rarity.slice("rarity_".length)}★`;
  }
};
