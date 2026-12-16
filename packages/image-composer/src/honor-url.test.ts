import { describe, expect, it } from "vitest";
import {
  toCanonicalHonorSpec,
  type HonorBirthdaySpec,
  type HonorBondsSpec,
  type HonorLiveMasterSpec,
  type HonorPictureSpec,
  type HonorRegularSpec
} from "./honor";
import { getLiveMasterDigits, getLiveMasterStarCount } from "./honor-geometry";
import { HONOR_BONDS_UNIT_COLORS } from "./honor-unit-colors";
import { buildPictureUrl, parsePictureUrl } from "./picture-url";

const examples: readonly (readonly [HonorPictureSpec, string])[] = [
  [
    {
      kind: "honor-regular",
      region: "en",
      slot: "main",
      body: "honor_0001",
      styled: false,
      rarity: 3,
      level: 7,
      word: null,
      medal: null
    },
    "/img/honor/regular/en/main.webp?b=honor_0001&r=3&lv=7&v=1"
  ],
  [
    {
      kind: "honor-regular",
      region: "jp",
      slot: "main",
      body: "honor_bg_style_01_21",
      styled: true,
      rarity: 4,
      level: 10,
      word: "honor_word_21_01_04",
      medal: 2
    },
    "/img/honor/regular/jp/main.webp?bg=honor_bg_style_01_21&r=4&lv=10&w=honor_word_21_01_04&md=2&v=1"
  ],
  [
    {
      kind: "honor-event",
      region: "tw",
      slot: "sub",
      body: "honor_bg_event_0001",
      rank: "honor_top_000100_event_x_cp1",
      frame: "event_x_cp1",
      rarity: 3
    },
    "/img/honor/event/tw/sub.webp?b=honor_bg_event_0001&rk=honor_top_000100_event_x_cp1&f=event_x_cp1&r=3&v=1"
  ],
  [
    {
      kind: "honor-birthday",
      region: "kr",
      slot: "main",
      body: "honor_bg_birthday_01_03",
      frame: "honor_frame_birthday_01_03",
      rarity: 1,
      level: 3
    },
    "/img/honor/birthday/kr/main.webp?b=honor_bg_birthday_01_03&f=honor_frame_birthday_01_03&r=1&lv=3&v=1"
  ],
  [
    {
      kind: "honor-live-master",
      region: "jp",
      slot: "main",
      body: "honor_3009_100",
      rarity: 4,
      level: 3,
      clearCount: 0
    },
    "/img/honor/live-master/jp/main.webp?b=honor_3009_100&r=4&lv=3&cc=0&v=1"
  ],
  [
    {
      kind: "honor-rank-match",
      region: "cn",
      slot: "sub",
      body: "season_1",
      tier: "common/tier_3",
      rarity: null
    },
    "/img/honor/rank-match/cn/sub.webp?b=season_1&t=common/tier_3&v=1"
  ],
  [
    {
      kind: "honor-bonds",
      region: "en",
      slot: "main",
      left: 21,
      right: 26,
      word: "honorname_2126_01_03",
      rarity: 3,
      level: 3,
      medal: null
    },
    "/img/honor/bonds/en/main.webp?u1=21&u2=26&w=honorname_2126_01_03&r=3&lv=3&v=1"
  ]
];

const parse = (url: string) => {
  const [path = "", query = ""] = url.replace(/^\/img\//, "").split("?");
  return parsePictureUrl(path, query ? `?${query}` : "");
};

describe("honor picture URLs", () => {
  it.each(examples)("builds and reads back %#", (spec, url) => {
    expect(buildPictureUrl(spec, "/img")).toBe(url);
    expect(parse(url)).toEqual({ ok: true, spec });
  });

  it.each([
    ["an unknown variant", "/img/honor/medal/en/main.webp?b=a&r=1&v=1", 404],
    ["another version", "/img/honor/regular/en/main.webp?b=a&r=1&v=2", 404],
    ["an unknown region", "/img/honor/regular/xx/main.webp?b=a&r=1&v=1", 400],
    ["an unknown slot", "/img/honor/regular/en/sub1.webp?b=a&r=1&v=1", 400],
    ["a missing body", "/img/honor/regular/en/main.webp?r=1&v=1", 400],
    ["both bodies", "/img/honor/regular/en/main.webp?b=a&bg=a&r=1&v=1", 400],
    ["a malformed bundle name", "/img/honor/regular/en/main.webp?b=A&r=1&v=1", 400],
    ["a path in a bundle name", "/img/honor/regular/en/main.webp?b=a/b&r=1&v=1", 400],
    ["an encoded bundle name", "/img/honor/regular/en/main.webp?b=a%5Fb&r=1&v=1", 400],
    ["rarity 0", "/img/honor/regular/en/main.webp?b=a&r=0&v=1", 400],
    ["a level with a leading zero", "/img/honor/regular/en/main.webp?b=a&r=1&lv=07&v=1", 400],
    ["level 0", "/img/honor/regular/en/main.webp?b=a&r=1&lv=0&v=1", 400],
    ["level 11, drawn as level 1", "/img/honor/regular/en/main.webp?b=a&r=1&lv=11&v=1", 400],
    ["level 1000", "/img/honor/regular/en/main.webp?b=a&r=1&lv=1000&v=1", 400],
    ["birthday level 6, drawn as 5", "/img/honor/birthday/en/main.webp?b=a&f=f&r=1&lv=6&v=1", 400],
    [
      "Live MASTER level 11, drawn as 1",
      "/img/honor/live-master/en/main.webp?b=a&r=1&lv=11&v=1",
      400
    ],
    ["Live MASTER level 0", "/img/honor/live-master/en/main.webp?b=a&r=1&lv=0&v=1", 400],
    [
      "clear count 1100, drawn as 100",
      "/img/honor/live-master/en/main.webp?b=a&r=1&cc=1100&v=1",
      400
    ],
    [
      "clear count 2005, drawn as 1005",
      "/img/honor/live-master/en/main.webp?b=a&r=1&cc=2005&v=1",
      400
    ],
    ["clear count 12345", "/img/honor/live-master/en/main.webp?b=a&r=1&cc=12345&v=1", 400],
    [
      "a clear count with a leading zero",
      "/img/honor/live-master/en/main.webp?b=a&r=1&cc=05&v=1",
      400
    ],
    ["bonds level 13, drawn as 3", "/img/honor/bonds/en/main.webp?u1=1&u2=2&lv=13&v=1", 400],
    ["medal tier 0", "/img/honor/regular/en/main.webp?b=a&r=1&md=0&v=1", 400],
    ["a word in a sub slot", "/img/honor/regular/en/sub.webp?b=a&r=1&w=x&v=1", 400],
    ["stars in a Live MASTER sub slot", "/img/honor/live-master/en/sub.webp?b=a&r=1&lv=2&v=1", 400],
    ["another parameter order", "/img/honor/regular/en/main.webp?r=1&b=a&v=1", 400],
    ["a repeated parameter", "/img/honor/regular/en/main.webp?b=a&b=a&r=1&v=1", 400],
    ["a parameter of another variant", "/img/honor/event/en/main.webp?b=a&rk=b&r=1&lv=2&v=1", 400],
    ["a missing version", "/img/honor/regular/en/main.webp?b=a&r=1", 400],
    [
      "free bonds colours",
      "/img/honor/bonds/en/main.webp?c1=3366cc&ch1=chr_sd_21_01&c2=33ccbb&ch2=chr_sd_26_01&v=1",
      400
    ],
    ["character unit 0", "/img/honor/bonds/en/main.webp?u1=0&u2=26&v=1", 400],
    ["character unit 57, not in the table", "/img/honor/bonds/en/main.webp?u1=57&u2=26&v=1", 400],
    ["a character unit with a leading zero", "/img/honor/bonds/en/main.webp?u1=021&u2=26&v=1", 400],
    ["a missing character unit", "/img/honor/bonds/en/main.webp?u1=21&v=1", 400],
    ["sides in another order", "/img/honor/bonds/en/main.webp?u2=26&u1=21&v=1", 400],
    ["a deep Rank Match name", "/img/honor/rank-match/en/main.webp?b=a/b/c&t=t&v=1", 400],
    ["an empty query", "/img/honor/regular/en/main.webp", 400]
  ])("refuses %s", (_, url, status) => {
    expect(parse(url)).toMatchObject({ ok: false, status });
  });
});

describe("canonical honor numbers", () => {
  const regular: HonorRegularSpec = {
    kind: "honor-regular",
    region: "jp",
    slot: "main",
    body: "honor_0001",
    styled: false,
    rarity: 1,
    level: 1,
    word: null,
    medal: null
  };
  const bonds: HonorBondsSpec = {
    kind: "honor-bonds",
    region: "jp",
    slot: "main",
    left: 1,
    right: 2,
    word: null,
    rarity: 1,
    level: 1,
    medal: null
  };
  const birthday: HonorBirthdaySpec = {
    kind: "honor-birthday",
    region: "jp",
    slot: "main",
    body: "honor_bg_birthday_01_03",
    frame: "honor_frame_birthday_01_03",
    rarity: 1,
    level: 1
  };
  const liveMaster: HonorLiveMasterSpec = {
    kind: "honor-live-master",
    region: "jp",
    slot: "main",
    body: "honor_3009_100",
    rarity: 1,
    level: 1,
    clearCount: 0
  };

  it.each([
    [1, 1],
    [5, 5],
    [10, 10],
    [11, 1],
    [20, 10],
    [25, 5],
    [999, 9]
  ])("draws regular and bonds level %i as level %i", (level, canonical) => {
    expect(toCanonicalHonorSpec({ ...regular, level }).level).toBe(canonical);
    expect(toCanonicalHonorSpec({ ...bonds, level }).level).toBe(canonical);
    expect(buildPictureUrl({ ...regular, level }, "")).toContain(`&lv=${canonical}&`);
    expect(buildPictureUrl({ ...bonds, level }, "")).toContain(`&lv=${canonical}&`);
  });

  it.each([
    [1, 1],
    [5, 5],
    [6, 5],
    [40, 5]
  ])("draws birthday level %i as level %i", (level, canonical) => {
    expect(toCanonicalHonorSpec({ ...birthday, level }).level).toBe(canonical);
    expect(buildPictureUrl({ ...birthday, level }, "")).toContain(`&lv=${canonical}&`);
  });

  it("draws a Live MASTER level as its lit star count", () => {
    for (let level = 1; level <= 100; level++) {
      const canonical = toCanonicalHonorSpec({ ...liveMaster, level }).level;
      expect(canonical).toBe(getLiveMasterStarCount(level));
      expect(canonical).toBe(((level - 1) % 10) + 1);
    }
    expect(buildPictureUrl({ ...liveMaster, level: 20 }, "")).toContain("&lv=10&");
  });

  it("gives every drawn clear count exactly one canonical count, the smallest that draws it", () => {
    const canonicalByDrawn = new Map<string, number>();
    for (let clearCount = 0; clearCount <= 25_000; clearCount++) {
      const drawn = getLiveMasterDigits(clearCount).join("");
      const canonical = toCanonicalHonorSpec({ ...liveMaster, clearCount }).clearCount!;
      expect(getLiveMasterDigits(canonical).join("")).toBe(drawn);
      expect(canonical).toBeLessThanOrEqual(clearCount);
      expect(canonical).toBeLessThanOrEqual(1099);
      expect(canonicalByDrawn.get(drawn) ?? canonical).toBe(canonical);
      canonicalByDrawn.set(drawn, canonical);
    }
    // "0"–"999" and the leading-zero "000"–"099" of counts from 1000 on.
    expect(canonicalByDrawn.size).toBe(1100);
    expect(
      [0, 999, 1000, 1005, 1099, 1100, 2000, 12_345, 100_100].map(
        (clearCount) => toCanonicalHonorSpec({ ...liveMaster, clearCount }).clearCount
      )
    ).toEqual([0, 999, 1000, 1005, 1099, 100, 1000, 345, 100]);
    expect(buildPictureUrl({ ...liveMaster, clearCount: 2005 }, "")).toContain("&cc=1005&");
  });

  it("reads back the highest canonical numbers", () => {
    const parse = (url: string) => {
      const [path = "", query = ""] = url.replace(/^\//, "").split("?");
      return parsePictureUrl(path, `?${query}`);
    };
    for (const spec of [
      { ...regular, level: 10 },
      { ...bonds, level: 10 },
      { ...birthday, level: 5 },
      { ...liveMaster, level: 10, clearCount: 1099 }
    ] satisfies HonorPictureSpec[]) {
      expect(parse(buildPictureUrl(spec, ""))).toEqual({ ok: true, spec });
    }
  });

  it("names a bonds side by any character unit id of the colour table", () => {
    expect(Object.keys(HONOR_BONDS_UNIT_COLORS)).toHaveLength(56);
    for (const id of Object.keys(HONOR_BONDS_UNIT_COLORS).map(Number)) {
      const spec = { ...bonds, left: id, right: id };
      const url = buildPictureUrl(spec, "");
      expect(url).toContain(`?u1=${id}&u2=${id}&`);
      expect(parsePictureUrl(url.slice(1).split("?")[0]!, `?${url.split("?")[1]}`)).toEqual({
        ok: true,
        spec
      });
    }
  });
});
