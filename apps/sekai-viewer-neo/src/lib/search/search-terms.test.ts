import { describe, expect, it } from "vitest";
import { interpretSearch, nameMatches, searchText, withoutTerm } from "./search-terms.js";

const all = () => true;

describe("interpretSearch", () => {
  it("reads a character's name in any language and order", () => {
    for (const q of [
      "miku",
      "Miku",
      "hatsune miku",
      "Miku Hatsune",
      "初音ミク",
      "ミク",
      "みく",
      "初音未来",
      "初音未來",
      "하츠네 미쿠"
    ]) {
      expect(interpretSearch(q).characters, q).toEqual([21]);
      expect(searchText(interpretSearch(q), all), q).toBe("");
    }
  });

  it("reads a Latin name cut short when it can only be one character", () => {
    expect(interpretSearch("mafu").characters).toEqual([18]);
    expect(interpretSearch("ichi").characters).toEqual([1]);
    // "shi" begins Shiho, Shizuku, Shiraishi…: left as text.
    expect(interpretSearch("shi").characters).toEqual([]);
  });

  it("reads a family name as everyone of that family", () => {
    expect(interpretSearch("hinomori").characters).toEqual([4, 8]);
    expect(interpretSearch("鏡音").characters).toEqual([22, 23]);
  });

  it("reads kinds, attributes and rarities with names", () => {
    const meaning = interpretSearch("miku cards");
    expect(meaning.characters).toEqual([21]);
    expect(meaning.cat).toBe("cards");
    const cards = interpretSearch("ena 4★ cute");
    expect(cards.characters).toEqual([19]);
    expect(cards.rarity).toBe("rarity_4");
    expect(cards.attr).toBe("cute");
    expect(interpretSearch("四星").rarity).toBe("rarity_4");
    expect(interpretSearch("生日").rarity).toBe("rarity_birthday");
  });

  it("reads terms inside CJK text without spaces", () => {
    const meaning = interpretSearch("初音ミクのカード");
    expect(meaning.characters).toEqual([21]);
    expect(meaning.cat).toBe("cards");
    expect(searchText(meaning, all)).toBe("");
    const songs = interpretSearch("宵崎奏的曲");
    expect(songs.characters).toEqual([17]);
    expect(songs.cat).toBe("songs");
    // A one-character name inside a word is not read ("演奏" is not Kanade).
    expect(interpretSearch("演奏").characters).toEqual([]);
  });

  it("reads units by their names and short forms", () => {
    expect(interpretSearch("leo/need").units).toEqual(["light_sound"]);
    expect(interpretSearch("ニーゴ").units).toEqual(["school_refusal"]);
    expect(interpretSearch("Nightcord at 25:00").units).toEqual(["school_refusal"]);
    expect(interpretSearch("虚拟歌手").units).toEqual(["piapro"]);
  });

  it("keeps other words, quoted words and two-letter names in company as text", () => {
    const meaning = interpretSearch('miku "cards" tell your world');
    expect(meaning.characters).toEqual([21]);
    expect(meaning.cat).toBeNull();
    expect(searchText(meaning, all)).toBe("cards tell your world");
    expect(interpretSearch("an").characters).toEqual([10]);
    expect(interpretSearch("tell an story").characters).toEqual([]);
  });

  it("leaves a term's words as text where the term does not apply", () => {
    const meaning = interpretSearch("happy synthesizer");
    expect(meaning.attr).toBe("happy");
    expect(searchText(meaning, (term) => term.kind !== "attr")).toBe("happy synthesizer");
  });

  it("drops a term's words", () => {
    const meaning = interpretSearch("miku cards");
    const cat = meaning.terms.find((term) => term.kind === "cat");
    expect(cat && withoutTerm(meaning, cat)).toBe("miku");
  });
});

describe("nameMatches", () => {
  it("suggests characters and units by the start of a name", () => {
    expect(nameMatches("shi").characters).toEqual([4, 8, 10, 11, 19]);
    expect(nameMatches("ミ").characters).toEqual([5, 20, 21]);
    expect(nameMatches("won").units).toEqual(["theme_park"]);
    expect(nameMatches("").characters).toEqual([]);
  });
});
