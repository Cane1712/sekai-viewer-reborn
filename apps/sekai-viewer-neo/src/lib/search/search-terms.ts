// What a search field's text means: characters, units, a kind of content, an attribute or a
// rarity, written in any of the game's languages whatever the server, and the rest as text to
// match names with. "miku cards", "初音ミクのカード" and "ena 4★" all read; a Latin name may be
// cut short ("mafu", "ichi") when it can only be one character. Words in quotes stay text.
import {
  cardAttributes,
  unitCodes,
  unitMembers,
  type CardAttribute,
  type UnitCode
} from "@platform/sekai-domain";
import { characterNames, unitNames } from "./names.js";

/** The kinds of content a search can lead to (Library tabs). */
export const searchKinds = [
  "cards",
  "songs",
  "events",
  "gacha",
  "live",
  "costumes",
  "honors",
  "stamps",
  "comics",
  "fixtures",
  "materials",
  "news"
] as const;
export type SearchKind = (typeof searchKinds)[number];
export type SearchRarity = "rarity_1" | "rarity_2" | "rarity_3" | "rarity_4" | "rarity_birthday";

export type SearchTerm =
  | { readonly kind: "character"; readonly ids: readonly number[] }
  | { readonly kind: "unit"; readonly unit: UnitCode }
  | { readonly kind: "cat"; readonly cat: SearchKind }
  | { readonly kind: "attr"; readonly attr: CardAttribute }
  | { readonly kind: "rarity"; readonly rarity: SearchRarity };

/** A piece of the text as typed: plain words, or the words of one term. */
export type SearchPart = { readonly text: string; readonly term: SearchTerm | null };

export type SearchMeaning = {
  readonly parts: readonly SearchPart[];
  readonly terms: readonly SearchTerm[];
  readonly characters: readonly number[];
  readonly units: readonly UnitCode[];
  readonly cat: SearchKind | null;
  readonly attr: CardAttribute | null;
  readonly rarity: SearchRarity | null;
};

const unitShortNames: Readonly<Record<UnitCode, readonly string[]>> = {
  light_sound: ["leoneed", "L/n", "レオニ"],
  idol: ["MMJ", "モモジャン"],
  street: ["VBS", "ビビバス"],
  theme_park: ["WxS", "ワンダショ"],
  school_refusal: ["N25", "ニーゴ", "Nightcord", "25時"],
  piapro: ["Virtual Singer", "バーチャルシンガー", "piapro"]
};

const kindWords: Readonly<Record<SearchKind, readonly string[]>> = {
  cards: ["card", "cards", "カード", "卡", "卡牌", "卡面", "카드"],
  songs: [
    "song",
    "songs",
    "music",
    "musics",
    "楽曲",
    "曲",
    "歌曲",
    "歌",
    "樂曲",
    "乐曲",
    "곡",
    "노래",
    "악곡"
  ],
  events: ["event", "events", "イベント", "活动", "活動", "이벤트"],
  gacha: ["gacha", "gachas", "ガチャ", "卡池", "扭蛋", "抽卡", "招募", "가챠", "뽑기"],
  live: [
    "virtual live",
    "virtual lives",
    "vlive",
    "バーチャルライブ",
    "虚拟live",
    "虛擬live",
    "버추얼 라이브"
  ],
  costumes: [
    "costume",
    "costumes",
    "outfit",
    "outfits",
    "衣装",
    "服装",
    "服裝",
    "衣裳",
    "코스튬",
    "의상"
  ],
  honors: ["title", "titles", "honor", "honors", "称号", "稱號", "칭호"],
  stamps: ["stamp", "stamps", "sticker", "stickers", "スタンプ", "贴纸", "貼圖", "表情", "스탬프"],
  comics: ["comic", "comics", "manga", "漫画", "漫畫", "4コマ", "만화"],
  fixtures: ["fixture", "fixtures", "furniture", "家具", "가구"],
  materials: ["material", "materials", "素材", "材料", "재료"],
  news: ["news", "お知らせ", "新闻", "新聞", "公告", "소식", "공지"]
};

const attrWords: Readonly<Record<CardAttribute, readonly string[]>> = {
  cute: ["cute", "キュート", "可爱", "可愛", "큐트"],
  cool: ["cool", "クール", "酷", "酷炫", "쿨"],
  pure: ["pure", "ピュア", "纯洁", "純潔", "純粋", "纯粹", "純粹", "퓨어"],
  happy: ["happy", "ハッピー", "快乐", "快樂", "해피"],
  mysterious: ["mysterious", "myst", "ミステリアス", "神秘", "미스테리어스"]
};

const birthdayWords = ["birthday", "bd", "バースデー", "生日", "생일"];

const toHiragana = (value: string): string =>
  value.replace(/[ァ-ヶ]/g, (char) => String.fromCodePoint((char.codePointAt(0) ?? 0) - 0x60));

/** One character as the alias table holds it: compatible form, lower case, hiragana, no marks. */
const normChar = (char: string): string =>
  toHiragana(char.normalize("NFKC").toLowerCase()).replace(/[^\p{L}\p{N}]/gu, "");

const norm = (value: string): string => [...value].map(normChar).join("");

const isLatin = (value: string): boolean => /^[a-z0-9]+$/.test(value);

type Target = SearchTerm;
const sameTarget = (a: Target, b: Target): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Every alias, normalised, and what it means (a family name may mean two characters). */
const aliases = new Map<string, Target>();
const addAlias = (name: string, target: Target): void => {
  const key = norm(name);
  if (!key) return;
  const known = aliases.get(key);
  if (known?.kind === "character" && target.kind === "character") {
    const ids = [...new Set([...known.ids, ...target.ids])].sort((a, b) => a - b);
    aliases.set(key, { kind: "character", ids });
  } else if (!known) {
    aliases.set(key, target);
  }
};
for (const [id, names] of Object.entries(characterNames)) {
  for (const name of names) addAlias(name, { kind: "character", ids: [Number(id)] });
}
for (const unit of unitCodes) {
  for (const name of [...unitNames[unit], ...unitShortNames[unit]]) {
    addAlias(name, { kind: "unit", unit });
  }
}
for (const cat of searchKinds)
  for (const word of kindWords[cat]) addAlias(word, { kind: "cat", cat });
for (const attr of cardAttributes) {
  for (const word of attrWords[attr]) addAlias(word, { kind: "attr", attr });
}
for (const word of birthdayWords) addAlias(word, { kind: "rarity", rarity: "rarity_birthday" });

const latinNameKeys = [...aliases.entries()].filter(
  ([key, target]) => isLatin(key) && target.kind === "character"
);

const starDigits: Readonly<Record<string, string>> = { 一: "1", 二: "2", 三: "3", 四: "4" };
/** "4★", "★4", "4*", "4star", "4星", "星4", "四星". */
const rarityOf = (word: string): SearchRarity | null => {
  const value = word.normalize("NFKC").toLowerCase();
  const match =
    /^([1-4一二三四])\s*(?:★|☆|\*|stars?|星)$/.exec(value) ?? /^(?:★|☆|星)\s*([1-4])$/.exec(value);
  const digit = match?.[1];
  return digit ? (`rarity_${starDigits[digit] ?? digit}` as SearchRarity) : null;
};

/** A Latin word cut short that can only mean one character (or one family). */
const prefixTarget = (key: string): Target | null => {
  if (key.length < 3 || !isLatin(key)) return null;
  const found = latinNameKeys.filter(([name]) => name.startsWith(key) && name !== key);
  const first = found[0]?.[1];
  return first && found.every(([, target]) => sameTarget(target, first)) ? first : null;
};

/** Particles left between names and kinds in CJK text ("初音ミクのカード"). */
const particles = new Set(["の", "的", "之", "と", "和", "與", "与", "및", "의"]);

/** Terms inside one word without spaces: the longest aliases of two characters or more. */
const scanWord = (word: string): SearchPart[] => {
  const chars = [...word];
  const keys = chars.map(normChar);
  const parts: SearchPart[] = [];
  let plain = "";
  let start = 0;
  while (start < chars.length) {
    let matched: { end: number; target: Target } | null = null;
    for (let end = chars.length; end > start; end--) {
      const key = keys.slice(start, end).join("");
      const found = aliases.get(key);
      // One character alone is a term only as a kind or attribute ending the word ("…の曲").
      const target =
        key.length >= 2 ||
        (end === chars.length && start > 0 && (found?.kind === "cat" || found?.kind === "attr"))
          ? found
          : undefined;
      if (target) {
        matched = { end, target };
        break;
      }
    }
    if (matched) {
      if (plain) parts.push({ text: plain, term: null });
      plain = "";
      parts.push({ text: chars.slice(start, matched.end).join(""), term: matched.target });
      start = matched.end;
    } else {
      plain += chars[start];
      start += 1;
    }
  }
  if (plain) parts.push({ text: plain, term: null });
  // A lone particle between two terms is not text.
  return parts.filter(
    (part, index) =>
      part.term !== null ||
      !particles.has(part.text) ||
      !(parts[index - 1]?.term && parts[index + 1]?.term)
  );
};

const MAX_WORDS = 4;

export const interpretSearch = (q: string): SearchMeaning => {
  const parts: SearchPart[] = [];
  const pieces = q.trim().match(/"[^"]*"?|\S+/g) ?? [];
  const single = pieces.length === 1;
  for (let index = 0; index < pieces.length;) {
    const piece = pieces[index] as string;
    if (piece.startsWith('"')) {
      parts.push({ text: piece, term: null });
      index += 1;
      continue;
    }
    let consumed = 0;
    for (let count = Math.min(MAX_WORDS, pieces.length - index); count >= 1; count--) {
      const words = pieces.slice(index, index + count);
      if (words.some((word) => word.startsWith('"'))) continue;
      const key = norm(words.join(""));
      const target = aliases.get(key);
      // Two-letter Latin names ("an", "rin" is fine) are words too often: alone only.
      if (target && !(isLatin(key) && key.length < 3 && !single)) {
        parts.push({ text: words.join(" "), term: target });
        consumed = count;
        break;
      }
    }
    if (consumed === 0) {
      const rarity = rarityOf(piece);
      const prefix = prefixTarget(norm(piece));
      if (rarity) parts.push({ text: piece, term: { kind: "rarity", rarity } });
      else if (prefix) parts.push({ text: piece, term: prefix });
      else if (isLatin(norm(piece))) parts.push({ text: piece, term: null });
      else parts.push(...scanWord(piece));
      consumed = 1;
    }
    index += consumed;
  }

  const terms = parts.flatMap((part) => (part.term ? [part.term] : []));
  const characters = [
    ...new Set(terms.flatMap((term) => (term.kind === "character" ? term.ids : [])))
  ];
  const units = [...new Set(terms.flatMap((term) => (term.kind === "unit" ? [term.unit] : [])))];
  const pick = <K extends SearchTerm["kind"]>(kind: K) =>
    terms.find((term): term is Extract<SearchTerm, { kind: K }> => term.kind === kind) ?? null;
  return {
    parts,
    terms,
    characters,
    units,
    cat: pick("cat")?.cat ?? null,
    attr: pick("attr")?.attr ?? null,
    rarity: pick("rarity")?.rarity ?? null
  };
};

/** The text left for a name search once the terms `applied` are taken out. */
export const searchText = (
  meaning: SearchMeaning,
  applied: (term: SearchTerm) => boolean
): string =>
  meaning.parts
    .filter((part) => !part.term || !applied(part.term))
    .map((part) => part.text.replace(/^"|"$/g, ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

/** The text typed, without the words of the terms `drop` picks. */
export const withoutTerms = (meaning: SearchMeaning, drop: (term: SearchTerm) => boolean): string =>
  meaning.parts
    .filter((part) => !part.term || !drop(part.term))
    .map((part) => part.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

/** The text typed, without the words of `term`. */
export const withoutTerm = (meaning: SearchMeaning, term: SearchTerm): string =>
  withoutTerms(meaning, (item) => item === term);

/** The members a unit's search narrows to (a unit's own characters, Virtual Singers included). */
export const unitCharacters = (unit: UnitCode): readonly number[] => unitMembers[unit];

/** Characters and units whose names begin with the text (suggestions while typing). */
export const nameMatches = (
  typed: string,
  limit = 6
): { readonly characters: number[]; readonly units: UnitCode[] } => {
  const key = norm(typed);
  const characters = new Set<number>();
  const units = new Set<UnitCode>();
  if (key.length === 0) return { characters: [], units: [] };
  for (const [alias, target] of aliases) {
    if (!alias.startsWith(key) || (key.length < 2 && isLatin(key))) continue;
    if (target.kind === "character") for (const id of target.ids) characters.add(id);
    else if (target.kind === "unit") units.add(target.unit);
  }
  return {
    characters: [...characters].sort((a, b) => a - b).slice(0, limit),
    units: [...units].slice(0, 2)
  };
};
