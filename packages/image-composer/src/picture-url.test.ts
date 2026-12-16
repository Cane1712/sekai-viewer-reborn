import { describe, expect, it } from "vitest";
import type { CardDeckSlimSpec, CardDeckSpec } from "./card-deck";
import type { CardGachaResultSpec } from "./card-gacha-result";
import type { CardLandscapeSpec } from "./card-landscape";
import type { CardThumbnailSpec } from "./card-thumbnail";
import {
  COMPOSITION_VERSIONS,
  buildPictureUrl,
  getPictureLayout,
  parsePictureUrl
} from "./picture-url";

const spec: CardThumbnailSpec = {
  kind: "card-thumbnail",
  region: "kr",
  assetBundleName: "res005_no012",
  trained: true,
  rarity: "bd",
  attr: "happy",
  masterRank: null,
  level: null
};

const CANONICAL_PATH = "card/thumbnail/kr/res005_no012_after_training.webp";
const CANONICAL_QUERY = `?r=bd&a=happy&v=${COMPOSITION_VERSIONS["card-thumbnail"]}`;

const landscape: CardLandscapeSpec = {
  kind: "card-landscape",
  region: "tw",
  assetBundleName: "res021_no035",
  trained: false,
  rarity: "4",
  attr: "pure",
  masterRank: 3
};

const LANDSCAPE_PATH = "card/landscape/tw/res021_no035_normal.webp";
const LANDSCAPE_QUERY = "?r=4&a=pure&m=3&v=1";

const deck: CardDeckSpec = {
  kind: "card-deck",
  region: "cn",
  assetBundleName: "res001_no004",
  trained: true,
  rarity: "4",
  attr: "cute",
  masterRank: 2,
  level: 55
};

const DECK_PATH = "card/deck/cn/res001_no004_after_training.webp";
const DECK_QUERY = "?r=4&a=cute&m=2&lv=55&v=2";

const slim: CardDeckSlimSpec = {
  kind: "card-deck-slim",
  region: "jp",
  assetBundleName: "res001_no004",
  trained: false,
  rarity: "2",
  attr: "happy"
};

const SLIM_PATH = "card/deck-slim/jp/res001_no004_normal.webp";
const SLIM_QUERY = "?r=2&a=happy&v=1";

const gachaResult: CardGachaResultSpec = {
  kind: "card-gacha-result",
  region: "en",
  assetBundleName: "res010_no020",
  trained: false,
  rarity: "3",
  attr: "cool",
  masterRank: 5
};

const GACHA_RESULT_PATH = "card/gacha-result/en/res010_no020_normal.webp";
const GACHA_RESULT_QUERY = "?r=3&a=cool&m=5&v=1";

const parseBuilt = (url: string) => {
  const parsed = new URL(url, "https://example.test");
  return parsePictureUrl(parsed.pathname.slice("/img/".length), parsed.search);
};

describe("buildPictureUrl", () => {
  it("builds the canonical URL under the mount point", () => {
    expect(COMPOSITION_VERSIONS).toEqual({
      "card-thumbnail": 3,
      "card-landscape": 1,
      "card-deck": 2,
      "card-deck-slim": 1,
      "card-gacha-result": 1,
      "honor-regular": 1,
      "honor-event": 1,
      "honor-birthday": 1,
      "honor-live-master": 1,
      "honor-rank-match": 1,
      "honor-bonds": 1
    });
    expect(buildPictureUrl(spec, "/img")).toBe(`/img/${CANONICAL_PATH}${CANONICAL_QUERY}`);
    expect(buildPictureUrl(spec, "/img/")).toBe(`/img/${CANONICAL_PATH}${CANONICAL_QUERY}`);
    expect(buildPictureUrl({ ...spec, trained: false, rarity: "2", attr: "cute" }, "")).toBe(
      "/card/thumbnail/kr/res005_no012_normal.webp?r=2&a=cute&v=3"
    );
  });

  it("round-trips through parsePictureUrl", () => {
    for (const trained of [false, true]) {
      for (const rarity of ["1", "2", "3", "4", "bd"] as const) {
        const original = { ...spec, trained, rarity };
        const url = new URL(buildPictureUrl(original, "/img"), "https://example.test");
        const result = parsePictureUrl(url.pathname.slice("/img/".length), url.search);
        expect(result).toEqual({ ok: true, spec: original });
      }
    }
  });

  it("builds thumbnail URLs with the master rank, then the level, before the version", () => {
    expect(buildPictureUrl({ ...spec, masterRank: 4, level: 60 }, "/img")).toBe(
      `/img/${CANONICAL_PATH}?r=bd&a=happy&m=4&lv=60&v=3`
    );
    expect(buildPictureUrl({ ...spec, level: 1 }, "/img")).toBe(
      `/img/${CANONICAL_PATH}?r=bd&a=happy&lv=1&v=3`
    );
    for (const masterRank of [null, 1, 5] as const) {
      for (const level of [null, 1, 60]) {
        const original = { ...spec, masterRank, level };
        expect(parseBuilt(buildPictureUrl(original, "/img"))).toEqual({
          ok: true,
          spec: original
        });
      }
    }
  });

  it("builds the canonical landscape URL, with the master rank before the version", () => {
    expect(buildPictureUrl(landscape, "/img")).toBe(`/img/${LANDSCAPE_PATH}${LANDSCAPE_QUERY}`);
    expect(buildPictureUrl({ ...landscape, trained: true, masterRank: null }, "/img")).toBe(
      "/img/card/landscape/tw/res021_no035_after_training.webp?r=4&a=pure&v=1"
    );
    expect(buildPictureUrl({ ...landscape, masterRank: 1 }, "")).toBe(
      "/card/landscape/tw/res021_no035_normal.webp?r=4&a=pure&m=1&v=1"
    );
  });

  it("round-trips landscape cards through parsePictureUrl", () => {
    for (const trained of [false, true]) {
      for (const rarity of ["1", "2", "3", "4", "bd"] as const) {
        for (const masterRank of [null, 1, 2, 3, 4, 5] as const) {
          const original = { ...landscape, trained, rarity, masterRank };
          const url = new URL(buildPictureUrl(original, "/img"), "https://example.test");
          const result = parsePictureUrl(url.pathname.slice("/img/".length), url.search);
          expect(result).toEqual({ ok: true, spec: original });
        }
      }
    }
  });

  it("builds the canonical deck card URL, with the master rank, then the level, before the version", () => {
    expect(buildPictureUrl(deck, "/img")).toBe(`/img/${DECK_PATH}${DECK_QUERY}`);
    expect(buildPictureUrl({ ...deck, masterRank: null }, "/img")).toBe(
      `/img/${DECK_PATH}?r=4&a=cute&lv=55&v=2`
    );
    expect(buildPictureUrl({ ...deck, level: null }, "/img")).toBe(
      `/img/${DECK_PATH}?r=4&a=cute&m=2&v=2`
    );
    expect(buildPictureUrl({ ...deck, masterRank: null, level: null }, "/img")).toBe(
      `/img/${DECK_PATH}?r=4&a=cute&v=2`
    );
  });

  it("round-trips deck cards through parsePictureUrl", () => {
    for (const trained of [false, true]) {
      for (const masterRank of [null, 1, 5] as const) {
        for (const level of [null, 1, 9, 10, 59, 60]) {
          const original = { ...deck, trained, masterRank, level };
          expect(parseBuilt(buildPictureUrl(original, "/img"))).toEqual({
            ok: true,
            spec: original
          });
        }
      }
    }
  });

  it("builds and round-trips slim deck and gacha result cards", () => {
    expect(buildPictureUrl(slim, "/img")).toBe(`/img/${SLIM_PATH}${SLIM_QUERY}`);
    expect(buildPictureUrl(gachaResult, "/img")).toBe(
      `/img/${GACHA_RESULT_PATH}${GACHA_RESULT_QUERY}`
    );
    for (const rarity of ["1", "2", "3", "4", "bd"] as const) {
      const slimCard = { ...slim, rarity };
      expect(parseBuilt(buildPictureUrl(slimCard, "/img"))).toEqual({ ok: true, spec: slimCard });
      for (const masterRank of [null, 1, 3] as const) {
        const card = { ...gachaResult, rarity, masterRank };
        expect(parseBuilt(buildPictureUrl(card, "/img"))).toEqual({ ok: true, spec: card });
      }
    }
  });

  it("dispatches the layout of a spec", () => {
    expect(getPictureLayout(spec).width).toBe(152);
    expect(getPictureLayout(landscape).width).toBe(940);
    expect(getPictureLayout(deck)).toMatchObject({ width: 310, height: 512 });
    expect(getPictureLayout(slim)).toMatchObject({ width: 200, height: 512 });
    expect(getPictureLayout(gachaResult)).toMatchObject({ width: 320, height: 180 });
  });
});

describe("parsePictureUrl", () => {
  it.each([
    ["an unknown kind", "card/banner/kr/res005_no012_normal.webp", CANONICAL_QUERY, 404],
    ["a missing segment", "card/thumbnail/res005_no012_normal.webp", CANONICAL_QUERY, 404],
    ["an extra segment", `${CANONICAL_PATH}/x`, CANONICAL_QUERY, 404],
    ["a traversal", "card/thumbnail/kr/../res005_no012_normal.webp", CANONICAL_QUERY, 404],
    ["an unknown region", "card/thumbnail/xx/res005_no012_normal.webp", CANONICAL_QUERY, 400],
    ["an upper-case region", "card/thumbnail/KR/res005_no012_normal.webp", CANONICAL_QUERY, 400],
    ["another file type", "card/thumbnail/kr/res005_no012_normal.png", CANONICAL_QUERY, 400],
    ["an unknown art state", "card/thumbnail/kr/res005_no012_trained.webp", CANONICAL_QUERY, 400],
    ["an empty name", "card/thumbnail/kr/_normal.webp", CANONICAL_QUERY, 400],
    ["a dot in the name", "card/thumbnail/kr/res005.no012_normal.webp", CANONICAL_QUERY, 400],
    ["a dot-dot name", "card/thumbnail/kr/.._normal.webp", CANONICAL_QUERY, 400],
    ["an encoded character", "card/thumbnail/kr/res005%5Fno012_normal.webp", CANONICAL_QUERY, 400],
    ["an encoded slash", "card/thumbnail/kr/res005%2Fno012_normal.webp", CANONICAL_QUERY, 400],
    ["no query", CANONICAL_PATH, "", 400],
    ["a missing parameter", CANONICAL_PATH, "?r=bd&a=happy", 400],
    ["an unknown parameter", CANONICAL_PATH, `${CANONICAL_QUERY}&x=1`, 400],
    ["a repeated parameter", CANONICAL_PATH, `${CANONICAL_QUERY}&v=3`, 400],
    ["an unknown rarity", CANONICAL_PATH, "?r=5&a=happy&v=3", 400],
    ["an unknown attribute", CANONICAL_PATH, "?r=bd&a=fire&v=3", 400],
    ["a malformed version", CANONICAL_PATH, "?r=bd&a=happy&v=02", 400],
    ["a non-numeric version", CANONICAL_PATH, "?r=bd&a=happy&v=two", 400],
    ["another parameter order", CANONICAL_PATH, "?a=happy&r=bd&v=3", 400],
    ["an encoded value", CANONICAL_PATH, "?r=b%64&a=happy&v=3", 400],
    ["a trailing ampersand", CANONICAL_PATH, `${CANONICAL_QUERY}&`, 400],
    ["the first version", CANONICAL_PATH, "?r=bd&a=happy&v=1", 404],
    ["the first version with a master rank", CANONICAL_PATH, "?r=bd&a=happy&m=3&v=1", 404],
    ["the second version", CANONICAL_PATH, "?r=bd&a=happy&lv=60&v=2", 404],
    ["a later version", CANONICAL_PATH, "?r=bd&a=happy&v=4", 404],
    ["a thumbnail master rank over 5", CANONICAL_PATH, "?r=bd&a=happy&m=6&v=3", 400],
    ["a thumbnail level 61", CANONICAL_PATH, "?r=bd&a=happy&lv=61&v=3", 400],
    ["a thumbnail level before its master rank", CANONICAL_PATH, "?r=bd&a=happy&lv=5&m=3&v=3", 400]
  ])("rejects %s", (_label, path, search, status) => {
    expect(parsePictureUrl(path, search)).toMatchObject({ ok: false, status });
  });
});

describe("parsePictureUrl for landscape cards", () => {
  it.each([
    ["a missing segment", "card/landscape/res021_no035_normal.webp", LANDSCAPE_QUERY, 404],
    ["a traversal", "card/landscape/tw/../res021_no035_normal.webp", LANDSCAPE_QUERY, 404],
    ["an unknown region", "card/landscape/xx/res021_no035_normal.webp", LANDSCAPE_QUERY, 400],
    ["an unknown art state", "card/landscape/tw/res021_no035_trained.webp", LANDSCAPE_QUERY, 400],
    ["an encoded character", "card/landscape/tw/res021%5Fno035_normal.webp", LANDSCAPE_QUERY, 400],
    ["no query", LANDSCAPE_PATH, "", 400],
    ["a missing version", LANDSCAPE_PATH, "?r=4&a=pure&m=3", 400],
    ["a repeated master rank", LANDSCAPE_PATH, "?r=4&a=pure&m=3&m=3&v=1", 400],
    ["an unknown parameter", LANDSCAPE_PATH, `${LANDSCAPE_QUERY}&x=1`, 400],
    ["a master rank over 5", LANDSCAPE_PATH, "?r=4&a=pure&m=6&v=1", 400],
    ["master rank 0, which the game does not draw", LANDSCAPE_PATH, "?r=4&a=pure&m=0&v=1", 400],
    ["a level on a landscape card", LANDSCAPE_PATH, "?r=4&a=pure&m=3&lv=50&v=1", 400],
    ["a negative master rank", LANDSCAPE_PATH, "?r=4&a=pure&m=-1&v=1", 400],
    ["a padded master rank", LANDSCAPE_PATH, "?r=4&a=pure&m=03&v=1", 400],
    ["an empty master rank", LANDSCAPE_PATH, "?r=4&a=pure&m=&v=1", 400],
    ["the master rank after the version", LANDSCAPE_PATH, "?r=4&a=pure&v=1&m=3", 400],
    ["the master rank first", LANDSCAPE_PATH, "?m=3&r=4&a=pure&v=1", 400],
    ["an encoded master rank", LANDSCAPE_PATH, "?r=4&a=pure&m=%33&v=1", 400],
    ["an unknown attribute", LANDSCAPE_PATH, "?r=4&a=fire&m=3&v=1", 400],
    ["another version", LANDSCAPE_PATH, "?r=4&a=pure&m=3&v=2", 404]
  ])("rejects %s", (_label, path, search, status) => {
    expect(parsePictureUrl(path, search)).toMatchObject({ ok: false, status });
  });

  it("reads a landscape card without a master rank", () => {
    expect(parsePictureUrl(LANDSCAPE_PATH, "?r=4&a=pure&v=1")).toEqual({
      ok: true,
      spec: { ...landscape, masterRank: null }
    });
  });
});

describe("parsePictureUrl for deck cards", () => {
  it.each([
    ["a missing segment", "card/deck/res001_no004_after_training.webp", DECK_QUERY, 404],
    ["an unknown region", "card/deck/xx/res001_no004_after_training.webp", DECK_QUERY, 400],
    ["no query", DECK_PATH, "", 400],
    ["a repeated level", DECK_PATH, "?r=4&a=cute&m=2&lv=55&lv=55&v=2", 400],
    ["level 0", DECK_PATH, "?r=4&a=cute&m=2&lv=0&v=2", 400],
    ["level 61", DECK_PATH, "?r=4&a=cute&m=2&lv=61&v=2", 400],
    ["a padded level", DECK_PATH, "?r=4&a=cute&m=2&lv=055&v=2", 400],
    ["a fractional level", DECK_PATH, "?r=4&a=cute&m=2&lv=5.5&v=2", 400],
    ["a negative level", DECK_PATH, "?r=4&a=cute&m=2&lv=-5&v=2", 400],
    ["an empty level", DECK_PATH, "?r=4&a=cute&m=2&lv=&v=2", 400],
    ["an encoded level", DECK_PATH, "?r=4&a=cute&m=2&lv=%355&v=2", 400],
    ["the level before the master rank", DECK_PATH, "?r=4&a=cute&lv=55&m=2&v=2", 400],
    ["the level after the version", DECK_PATH, "?r=4&a=cute&m=2&v=2&lv=55", 400],
    ["master rank 0", DECK_PATH, "?r=4&a=cute&m=0&lv=55&v=2", 400],
    ["an unknown parameter", DECK_PATH, `${DECK_QUERY}&x=1`, 400],
    ["the first version", DECK_PATH, "?r=4&a=cute&m=2&lv=55&v=1", 404],
    ["another version", DECK_PATH, "?r=4&a=cute&m=2&lv=55&v=3", 404]
  ])("rejects %s", (_label, path, search, status) => {
    expect(parsePictureUrl(path, search)).toMatchObject({ ok: false, status });
  });

  it("reads a deck card without a level or master rank", () => {
    expect(parsePictureUrl(DECK_PATH, "?r=4&a=cute&v=2")).toEqual({
      ok: true,
      spec: { ...deck, masterRank: null, level: null }
    });
  });
});

describe("parsePictureUrl for slim deck and gacha result cards", () => {
  it.each([
    ["a master rank on a slim deck card", SLIM_PATH, "?r=2&a=happy&m=2&v=1", 400],
    ["a level on a slim deck card", SLIM_PATH, "?r=2&a=happy&lv=20&v=1", 400],
    ["another slim deck version", SLIM_PATH, "?r=2&a=happy&v=2", 404],
    ["a level on a gacha result card", GACHA_RESULT_PATH, "?r=3&a=cool&m=5&lv=20&v=1", 400],
    ["master rank 0 on a gacha result card", GACHA_RESULT_PATH, "?r=3&a=cool&m=0&v=1", 400],
    ["another gacha result version", GACHA_RESULT_PATH, "?r=3&a=cool&m=5&v=2", 404],
    ["an unknown art state", "card/gacha-result/en/res010_no020_x.webp", GACHA_RESULT_QUERY, 400]
  ])("rejects %s", (_label, path, search, status) => {
    expect(parsePictureUrl(path, search)).toMatchObject({ ok: false, status });
  });
});
