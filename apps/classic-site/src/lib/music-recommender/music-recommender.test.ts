import { describe, expect, it } from "vitest";
import {
  JP_SOLO_FORMULA_VERSION,
  MUSIC_META_MINIMUM_RECORD_COUNT,
  MUSIC_META_SOURCES,
  calculateJpSoloYield,
  calculateLowestSoloScore,
  getMultiLiveSkillRate,
  makeRegionChartKey,
  rankJpSoloRecommendations,
  type JpSoloYieldInputs,
  type MusicMeta,
  type MusicMetaDataset
} from "./music-recommender";

const makeMusicMeta = (musicId: number, overrides: Partial<MusicMeta> = {}): MusicMeta => ({
  musicId,
  difficulty: "expert",
  musicTime: 120,
  eventRate: 100,
  baseScore: 100,
  baseScoreAuto: 80,
  skillScoreSolo: [1, 2, 3, 4, 5, 6],
  skillScoreAuto: [6, 5, 4, 3, 2, 1],
  ...overrides
});

const makeDataset = (records: MusicMeta[] = [makeMusicMeta(5)]): MusicMetaDataset => {
  const items = [...records];
  let nextMusicId = Math.max(0, ...items.map((item) => item.musicId)) + 1;
  while (items.length < MUSIC_META_MINIMUM_RECORD_COUNT) {
    items.push(makeMusicMeta(nextMusicId));
    nextMusicId += 1;
  }

  return {
    status: "available",
    source: MUSIC_META_SOURCES["sekai-best"],
    items,
    provenance: {
      sourceId: "sekai-best",
      sourceUrl: MUSIC_META_SOURCES["sekai-best"].url,
      contentHash: `sha256:${"a".repeat(64)}`,
      recordCount: items.length,
      fetchedAt: "2026-09-25T00:00:00.000Z",
      lastModifiedAt: "2026-09-25T00:00:00.000Z"
    }
  };
};

const makeInputs = (overrides: Partial<JpSoloYieldInputs> = {}): JpSoloYieldInputs => ({
  region: "jp",
  mode: "solo",
  deckPower: 1,
  deckBonus: 0,
  boostMultiplier: 1,
  cardLength: 1,
  skillAllocation: { strategy: "default", skillEffects: [100] },
  ...overrides
});

describe("JP Solo yield calculation", () => {
  it("applies score and event-point floors in the documented order", () => {
    const dataset = makeDataset([
      makeMusicMeta(5, {
        baseScore: 10.5,
        eventRate: 103.7,
        skillScoreSolo: [2, 1, 10, 10, 10, 10]
      })
    ]);
    const result = calculateJpSoloYield(dataset, {
      ...makeInputs({
        deckPower: 200_000,
        deckBonus: 7.5,
        boostMultiplier: 3,
        cardLength: 2,
        skillAllocation: { strategy: "default", skillEffects: [75, 25] }
      }),
      musicId: 5,
      difficulty: "expert"
    });

    expect(result).toMatchObject({
      status: "available",
      score: 9_800_000,
      eventPoints: 1_971,
      formulaVersion: JP_SOLO_FORMULA_VERSION,
      provenance: {
        sourceId: "sekai-best",
        sourceUrl: MUSIC_META_SOURCES["sekai-best"].url,
        contentHash: `sha256:${"a".repeat(64)}`
      }
    });
  });

  it("preserves an explicit skill-to-coefficient sequence while default allocation sorts both", () => {
    const dataset = makeDataset([
      makeMusicMeta(5, {
        baseScore: 0,
        skillScoreSolo: [1, 2, 3, 4, 5, 6]
      })
    ]);
    const shared = {
      region: "jp",
      mode: "solo",
      deckPower: 1,
      deckBonus: 0,
      boostMultiplier: 1,
      cardLength: 2
    } as const;
    const defaultResult = calculateJpSoloYield(dataset, {
      ...shared,
      skillAllocation: { strategy: "default", skillEffects: [300, 100] },
      musicId: 5,
      difficulty: "expert"
    });
    const explicitResult = calculateJpSoloYield(dataset, {
      ...shared,
      skillAllocation: {
        strategy: "explicit",
        skillSequence: [
          { coefficientIndex: 1, effectiveSkillRate: 100 },
          { coefficientIndex: 0, effectiveSkillRate: 300 }
        ]
      },
      musicId: 5,
      difficulty: "expert"
    });

    expect(defaultResult).toMatchObject({ status: "available", score: 28 });
    expect(explicitResult).toMatchObject({ status: "available", score: 20 });
  });

  it("returns unavailable with missing fields and a reason instead of defaulting inputs", () => {
    const result = calculateJpSoloYield(makeDataset(), {
      region: "jp",
      mode: "solo",
      musicId: 5,
      difficulty: "expert",
      deckPower: null,
      deckBonus: 0,
      boostMultiplier: 1,
      cardLength: 1,
      skillAllocation: { strategy: "default", skillEffects: [100] }
    });

    expect(result).toMatchObject({
      status: "unavailable",
      reasonCode: "missing-inputs",
      missingFields: ["deckPower"]
    });
  });

  it("orders missing and invalid input diagnostics deterministically", () => {
    const result = calculateJpSoloYield(makeDataset(), {
      ...makeInputs({
        deckPower: null,
        deckBonus: -1,
        boostMultiplier: null,
        cardLength: 7,
        skillAllocation: null
      }),
      musicId: 5,
      difficulty: "expert"
    });

    expect(result).toMatchObject({
      status: "unavailable",
      reasonCode: "missing-inputs",
      missingFields: ["boostMultiplier", "deckPower", "skillAllocation"],
      invalidFields: ["cardLength", "deckBonus"]
    });
  });

  it("orders missing and invalid song diagnostics deterministically", () => {
    const missing = calculateJpSoloYield(makeDataset(), {
      ...makeInputs(),
      musicId: null,
      difficulty: ""
    });
    const invalid = calculateJpSoloYield(makeDataset(), {
      ...makeInputs(),
      musicId: 0,
      difficulty: "unknown"
    });

    expect(missing).toMatchObject({
      status: "unavailable",
      reasonCode: "missing-inputs",
      missingFields: ["difficulty", "musicId"]
    });
    expect(invalid).toMatchObject({
      status: "unavailable",
      reasonCode: "invalid-inputs",
      invalidFields: ["difficulty", "musicId"]
    });
  });

  it.each([0, -1, 2.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects deckPower that is not a positive safe integer (%s)",
    (deckPower) => {
      const result = calculateJpSoloYield(makeDataset(), {
        ...makeInputs({ deckPower }),
        musicId: 5,
        difficulty: "expert"
      });

      expect(result).toMatchObject({
        status: "unavailable",
        reasonCode: "invalid-inputs",
        invalidFields: ["deckPower"]
      });
    }
  );

  it.each([
    ["an unsupported region", { region: "cn", mode: "solo" }, "unsupported-region"],
    ["another mode", { region: "jp", mode: "challenge" }, "unsupported-mode"]
  ])("does not calculate for %s", (_label, overrides, reasonCode) => {
    const result = calculateJpSoloYield(makeDataset(), {
      ...makeInputs(overrides),
      musicId: 5,
      difficulty: "expert"
    });

    expect(result).toMatchObject({ status: "unavailable", reasonCode });
  });

  it("does not reject a dataset for its age or a missing Last-Modified", () => {
    const dataset = makeDataset();
    if (dataset.status !== "available") throw new Error("Expected fixture catalog.");
    const request = { ...makeInputs(), musicId: 5, difficulty: "expert" };

    for (const lastModifiedAt of ["2020-01-01T00:00:00.000Z", null]) {
      const result = calculateJpSoloYield(
        { ...dataset, provenance: { ...dataset.provenance, lastModifiedAt } },
        request
      );
      expect(result.status).toBe("available");
    }
  });

  it("rejects source-mixed datasets", () => {
    const dataset = makeDataset();
    if (dataset.status !== "available") throw new Error("Expected fixture catalog.");
    const mixedDataset: MusicMetaDataset = {
      ...dataset,
      provenance: { ...dataset.provenance, sourceId: "moesekai" }
    };

    expect(
      calculateJpSoloYield(mixedDataset, {
        ...makeInputs(),
        musicId: 5,
        difficulty: "expert"
      })
    ).toMatchObject({ status: "unavailable", reasonCode: "mixed-data" });
  });

  it("ranks results deterministically with song and difficulty tie-breakers", () => {
    const dataset = makeDataset([
      makeMusicMeta(20, { baseScore: 300, skillScoreSolo: [0, 0, 0, 0, 0, 0] }),
      makeMusicMeta(3, { baseScore: 300, skillScoreSolo: [0, 0, 0, 0, 0, 0] }),
      makeMusicMeta(1, {
        difficulty: "master",
        baseScore: 300,
        skillScoreSolo: [0, 0, 0, 0, 0, 0]
      })
    ]);
    if (dataset.status !== "available") throw new Error("Expected fixture catalog.");
    const reversedDataset: MusicMetaDataset = { ...dataset, items: [...dataset.items].reverse() };
    const inputs = makeInputs({ skillAllocation: { strategy: "default", skillEffects: [0] } });

    const forward = rankJpSoloRecommendations(dataset, inputs, "eventPoints");
    const reversed = rankJpSoloRecommendations(reversedDataset, inputs, "eventPoints");

    expect(forward).toMatchObject({ status: "available", rankBy: "eventPoints" });
    if (forward.status !== "available" || reversed.status !== "available") return;
    expect(forward.items.map(({ music }) => [music.musicId, music.difficulty])).toEqual(
      reversed.items.map(({ music }) => [music.musicId, music.difficulty])
    );
    expect(forward.items.slice(0, 3).map(({ music }) => [music.musicId, music.difficulty])).toEqual(
      [
        [1, "master"],
        [3, "expert"],
        [20, "expert"]
      ]
    );
    expect(forward.items.map(({ rank }) => rank)).toEqual(
      Array.from({ length: MUSIC_META_MINIMUM_RECORD_COUNT }, (_, index) => index + 1)
    );
  });
});

describe("region scope for TW, EN, and KR", () => {
  const dataset = makeDataset([
    makeMusicMeta(5),
    makeMusicMeta(6),
    makeMusicMeta(6, { difficulty: "master", baseScore: 200 })
  ]);
  const charts = (...keys: Array<[number, string]>): Set<string> =>
    new Set(keys.map(([musicId, difficulty]) => makeRegionChartKey(musicId, difficulty)));

  it.each(["tw", "en", "kr"])("ranks only the charts the %s master data lists", (region) => {
    const result = rankJpSoloRecommendations(
      dataset,
      makeInputs({ region }),
      "score",
      charts([5, "expert"], [6, "master"])
    );

    expect(result.status).toBe("available");
    if (result.status !== "available") return;
    expect(result.items.map(({ music }) => `${music.musicId}:${music.difficulty}`)).toEqual([
      "6:master",
      "5:expert"
    ]);
  });

  it("uses the JP values for a chart the region shares with JP", () => {
    const jp = rankJpSoloRecommendations(dataset, makeInputs(), "score");
    const tw = rankJpSoloRecommendations(
      dataset,
      makeInputs({ region: "tw" }),
      "score",
      charts([6, "master"])
    );

    if (jp.status !== "available" || tw.status !== "available")
      throw new Error("Expected ranking.");
    const jpMaster = jp.items.find(
      ({ music }) => music.musicId === 6 && music.difficulty === "master"
    );
    expect(tw.items).toHaveLength(1);
    expect(tw.items[0]).toMatchObject({
      score: jpMaster?.score,
      eventPoints: jpMaster?.eventPoints
    });
  });

  it("leaves JP unfiltered, with or without a chart list", () => {
    const withoutList = rankJpSoloRecommendations(dataset, makeInputs(), "score");
    const withList = rankJpSoloRecommendations(
      dataset,
      makeInputs(),
      "score",
      charts([5, "expert"])
    );

    expect(withList).toEqual(withoutList);
    expect(withoutList.status === "available" && withoutList.items.length).toBe(
      dataset.status === "available" ? dataset.items.length : -1
    );
  });

  it.each([
    ["without the region's chart list", null, "region-data-unavailable"],
    ["when no chart of the region has a record", charts([1_000_000, "expert"]), "incomplete-data"]
  ])("is unavailable %s", (_label, regionCharts, reasonCode) => {
    expect(
      rankJpSoloRecommendations(dataset, makeInputs({ region: "kr" }), "score", regionCharts)
    ).toMatchObject({ status: "unavailable", reasonCode });
  });

  it("never computes a single chart the region does not list", () => {
    const request = { ...makeInputs({ region: "en" }), musicId: 5, difficulty: "expert" };

    expect(calculateJpSoloYield(dataset, request, charts([6, "master"]))).toMatchObject({
      status: "unavailable",
      reasonCode: "incomplete-data"
    });
    expect(calculateJpSoloYield(dataset, request, charts([5, "expert"]))).toMatchObject({
      status: "available"
    });
    expect(calculateJpSoloYield(dataset, request)).toMatchObject({
      status: "unavailable",
      reasonCode: "region-data-unavailable"
    });
  });
});

describe("Auto mode (formula jp-auto-community-v1)", () => {
  // The real record of music 1, master (vectors V0 and V1 in
  // docs/viewer-implementation/tools-site-yield-validation.md).
  const music1Master = makeMusicMeta(1, {
    difficulty: "master",
    eventRate: 114,
    baseScore: 1.1599442522953187,
    baseScoreAuto: 0.7735,
    skillScoreSolo: [
      0.03796830587347502, 0.03652851213683813, 0.05339327757514775, 0.04202641177210418,
      0.0637942585838259, 0.05121274053578169
    ],
    skillScoreAuto: [
      0.026461074078732237, 0.02509910703056219, 0.036286693497673245, 0.028017607848069427,
      0.04173456169035342, 0.032589925795497424
    ]
  });
  const explicitRates = [140, 130, 120, 110, 100, 90].map(
    (effectiveSkillRate, coefficientIndex) => ({
      coefficientIndex,
      effectiveSkillRate
    })
  );
  const vectorInputs = (mode: string, boostMultiplier = 1): JpSoloYieldInputs =>
    makeInputs({
      mode,
      deckPower: 300_000,
      deckBonus: 200,
      boostMultiplier,
      cardLength: 6,
      skillAllocation: { strategy: "explicit", skillSequence: explicitRates }
    });
  const calculate = (mode: string, boostMultiplier = 1) =>
    calculateJpSoloYield(makeDataset([music1Master]), {
      ...vectorInputs(mode, boostMultiplier),
      musicId: 1,
      difficulty: "master"
    });

  it("reproduces vector V1 with the Auto base term and skill array", () => {
    expect(calculate("auto")).toMatchObject({
      status: "available",
      score: 1_186_323,
      eventPoints: 543,
      formulaVersion: "jp-auto-community-v1"
    });
    expect(calculate("auto", 5)).toMatchObject({ eventPoints: 2_715 });
  });

  it("keeps vector V0 for Solo from the same record", () => {
    expect(calculate("solo")).toMatchObject({
      status: "available",
      score: 1_776_928,
      eventPoints: 642,
      formulaVersion: "jp-solo-community-v1"
    });
  });

  it("reproduces vector V5: a World Bloom live is a Solo or Auto live on the total deck bonus", () => {
    // The event type does not enter the formula; the support deck bonus is part of the deck bonus.
    const mainDeckBonus = 150;
    const supportDeckBonus = 50;
    const calculateWith = (mode: string, deckBonus: number) =>
      calculateJpSoloYield(makeDataset([music1Master]), {
        ...vectorInputs(mode),
        deckBonus,
        musicId: 1,
        difficulty: "master"
      });

    expect(calculateWith("solo", mainDeckBonus + supportDeckBonus)).toMatchObject({
      score: 1_776_928,
      eventPoints: 642
    });
    expect(calculateWith("auto", mainDeckBonus + supportDeckBonus)).toMatchObject({
      score: 1_186_323,
      eventPoints: 543
    });
    // Without the support deck bonus: floor(188 x 1.14 x 2.5) and floor(159 x 1.14 x 2.5).
    expect(calculateWith("solo", mainDeckBonus)).toMatchObject({
      score: 1_776_928,
      eventPoints: 535
    });
    expect(calculateWith("auto", mainDeckBonus)).toMatchObject({
      score: 1_186_323,
      eventPoints: 453
    });
  });

  it("does not let the Auto fields change a Solo result or the reverse", () => {
    const changedAuto = makeMusicMeta(1, {
      ...music1Master,
      baseScoreAuto: 9,
      skillScoreAuto: [9, 9, 9, 9, 9, 9]
    });
    const changedSolo = makeMusicMeta(1, {
      ...music1Master,
      baseScore: 9,
      skillScoreSolo: [9, 9, 9, 9, 9, 9]
    });
    const request = { ...vectorInputs("solo"), musicId: 1, difficulty: "master" };

    expect(calculateJpSoloYield(makeDataset([changedAuto]), request)).toMatchObject({
      score: 1_776_928
    });
    expect(
      calculateJpSoloYield(makeDataset([changedSolo]), { ...request, mode: "auto" })
    ).toMatchObject({ score: 1_186_323 });
  });

  it("pairs sorted Auto coefficients with sorted skill rates by default", () => {
    const music = makeMusicMeta(7, {
      baseScoreAuto: 1,
      skillScoreSolo: [0, 0, 0, 0, 0, 0],
      skillScoreAuto: [0.3, 0.1, 0.2, 0, 0, 0]
    });
    const result = calculateJpSoloYield(makeDataset([music]), {
      ...makeInputs({
        mode: "auto",
        deckPower: 1000,
        cardLength: 3,
        skillAllocation: { strategy: "default", skillEffects: [100, 300, 200] }
      }),
      musicId: 7,
      difficulty: "expert"
    });

    // Sorted coefficients 0.1, 0.2, 0.3 meet sorted rates 100, 200, 300: 1 + 0.1 + 0.4 + 0.9; an
    // unsorted pairing would give 8,400.
    expect(result).toMatchObject({ status: "available", score: 9600 });
  });

  it("ranks Auto results by the Auto figures", () => {
    const dataset = makeDataset([
      makeMusicMeta(1, { baseScore: 500, baseScoreAuto: 1, skillScoreAuto: [0, 0, 0, 0, 0, 0] }),
      makeMusicMeta(2, { baseScore: 1, baseScoreAuto: 500, skillScoreAuto: [0, 0, 0, 0, 0, 0] })
    ]);
    const solo = rankJpSoloRecommendations(dataset, makeInputs(), "score");
    const auto = rankJpSoloRecommendations(dataset, makeInputs({ mode: "auto" }), "score");

    expect(solo.status === "available" && solo.items[0].music.musicId).toBe(1);
    expect(auto.status === "available" && auto.items[0].music.musicId).toBe(2);
    expect(auto.status === "available" && auto.formulaVersion).toBe("jp-auto-community-v1");
  });

  it.each(["challenge", "cheerful", "world-bloom"])("still refuses the %s mode", (mode) => {
    expect(
      calculateJpSoloYield(makeDataset(), {
        ...makeInputs({ mode }),
        musicId: 5,
        difficulty: "expert"
      })
    ).toMatchObject({ status: "unavailable", reasonCode: "unsupported-mode" });
  });
});

describe("Multi mode (classic scoreCalc.ts, formula jp-multi-classic-v1)", () => {
  // Hand-made record: base 1.0, fever 0.5, multi coefficients summing to 0.7, rate 120%.
  const multiMeta = makeMusicMeta(1, {
    difficulty: "master",
    eventRate: 120,
    baseScore: 1,
    skillScoreMulti: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2],
    feverScore: 0.5
  });
  // Solo slots for a team of leader 80%, members 60% and 80%: five members, leader sixth.
  const slots = [80, 60, 80, 0, 0, 80];
  const calculate = (overrides: Partial<JpSoloYieldInputs> = {}) =>
    calculateJpSoloYield(makeDataset([multiMeta]), {
      ...makeInputs({
        mode: "multi",
        deckPower: 100_000,
        deckBonus: 50,
        cardLength: 6,
        skillAllocation: { strategy: "default", skillEffects: slots }
      }),
      ...overrides,
      musicId: 1,
      difficulty: "master"
    });

  it("adds a fifth of each other member's skill to the leader's", () => {
    // 80 + (60 + 80) / 5 = 108
    expect(getMultiLiveSkillRate(slots)).toBe(108);
    expect(getMultiLiveSkillRate([100, 100, 100, 100, 100, 100])).toBe(180);
    expect(getMultiLiveSkillRate([0, 0, 0, 0, 0, 0])).toBe(0);
  });

  it("matches hand-computed scores and event points", () => {
    // (1 + 0.7 x 1.08 + 0.5) x 4 x 100,000 = 902,400
    // (100 + 45 + 9) x 1.2 x 1.5 = 277.2 -> 277
    expect(calculate()).toMatchObject({
      status: "available",
      score: 902_400,
      eventPoints: 277,
      formulaVersion: "jp-multi-classic-v1"
    });
    expect(calculate({ boostMultiplier: 5 })).toMatchObject({ eventPoints: 1_385 });
    // 2.256 x 4 x 250,000 = 2,256,000; the others' term is capped at 1.1M:
    // (100 + 112 + 11) x 1.8 = 401.4 -> 401
    expect(calculate({ deckPower: 250_000 })).toMatchObject({
      score: 2_256_000,
      eventPoints: 401
    });
    // The own score has no cap: (100 + 225 + 11) x 1.8 = 604.8 -> 604
    expect(calculate({ deckPower: 500_000 })).toMatchObject({ eventPoints: 604 });
    // No skills: (1 + 0.5) x 4 x 100,000 = 600,000; (100 + 30 + 6) x 1.8 = 244.8 -> 244
    expect(
      calculate({ skillAllocation: { strategy: "default", skillEffects: [0, 0, 0, 0, 0, 0] } })
    ).toMatchObject({ score: 600_000, eventPoints: 244 });
  });

  it("is unavailable for a record without multi values", () => {
    const { skillScoreMulti: _multi, feverScore: _fever, ...soloOnly } = multiMeta;
    void _multi;
    void _fever;
    expect(
      calculateJpSoloYield(makeDataset([soloOnly]), {
        ...makeInputs({
          mode: "multi",
          cardLength: 6,
          skillAllocation: { strategy: "default", skillEffects: slots }
        }),
        musicId: 1,
        difficulty: "master"
      })
    ).toMatchObject({ status: "unavailable", reasonCode: "incomplete-data" });
  });
});

describe("Multi mode edge cases", () => {
  const multiMeta = makeMusicMeta(1, {
    difficulty: "master",
    eventRate: 120,
    baseScore: 1,
    skillScoreMulti: [0.1, 0.1, 0.1, 0.1, 0.1, 0.2],
    feverScore: 0.5
  });
  const calculateMulti = (overrides: Partial<JpSoloYieldInputs>) =>
    calculateJpSoloYield(makeDataset([multiMeta]), {
      ...makeInputs({ mode: "multi", deckPower: 100_000, deckBonus: 50, cardLength: 6 }),
      ...overrides,
      musicId: 1,
      difficulty: "master"
    });

  it("treats a missing leader slot as no leader skill", () => {
    // 0 + (50 + 50) / 5 = 20
    expect(getMultiLiveSkillRate([50, 50])).toBe(20);
  });

  it("places an explicit skill sequence on its slots, as the default allocation would", () => {
    const explicit = calculateMulti({
      skillAllocation: {
        strategy: "explicit",
        skillSequence: [
          { coefficientIndex: 5, effectiveSkillRate: 80 },
          { coefficientIndex: 0, effectiveSkillRate: 80 },
          { coefficientIndex: 1, effectiveSkillRate: 60 },
          { coefficientIndex: 2, effectiveSkillRate: 80 },
          { coefficientIndex: 3, effectiveSkillRate: 0 },
          { coefficientIndex: 4, effectiveSkillRate: 0 }
        ]
      }
    });
    expect(explicit).toMatchObject({ status: "available", score: 902_400, eventPoints: 277 });
  });

  it("is unavailable when the result leaves the safe integer range", () => {
    expect(
      calculateMulti({
        deckPower: Number.MAX_SAFE_INTEGER,
        skillAllocation: { strategy: "default", skillEffects: [80, 60, 80, 0, 0, 80] }
      })
    ).toMatchObject({ status: "unavailable", reasonCode: "invalid-inputs" });
  });
});

describe("lowest Solo score without a usable range", () => {
  const record = makeMusicMeta(1, {
    baseScore: 1,
    baseScoreAuto: 0.5,
    skillScoreSolo: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6],
    skillScoreAuto: [0.6, 0.5, 0.4, 0.3, 0.2, 0.1]
  });
  const valid = {
    mode: "solo",
    deckPower: 100_000,
    cardLength: 3,
    skillAllocation: { strategy: "default", skillEffects: [100, 50, 0] }
  } as const;
  type LowestInputs = Parameters<typeof calculateLowestSoloScore>[1];
  const lowest = (overrides: Partial<Record<keyof LowestInputs, unknown>>) =>
    calculateLowestSoloScore(record, { ...valid, ...overrides } as LowestInputs);

  it("has no leader slot for a team of fewer than six", () => {
    // Members 100, 50, 0 on coefficients 0.1, 0.2, 0.3: 1 + 0.1 + 0.1 + 0 = 1.2
    expect(lowest({})).toBe(Math.floor(1.2 * 100_000 * 4));
  });

  it("reads the Auto base term and coefficients in Auto mode", () => {
    // Members 100, 50, 0 on Auto coefficients 0.4, 0.5, 0.6: 0.5 + 0.4 + 0.25 + 0 = 1.15
    expect(lowest({ mode: "auto" })).toBe(Math.floor(1.15 * 100_000 * 4));
  });

  it("reads the old Solo mode name as Solo", () => {
    expect(lowest({ mode: "jp-solo" })).toBe(lowest({}));
  });

  it("is null for Multi, which has one combined rate", () => {
    expect(lowest({ mode: "multi" })).toBeNull();
  });

  it("is null for a deck power the ranking would refuse", () => {
    for (const deckPower of [null, 0, -1, 1.5]) {
      expect(lowest({ deckPower }), String(deckPower)).toBeNull();
    }
  });

  it("is null for a team size the ranking would refuse", () => {
    for (const cardLength of [null, 0, 2.5]) {
      expect(lowest({ cardLength }), String(cardLength)).toBeNull();
    }
  });

  it("is null for an explicit or missing skill allocation", () => {
    expect(
      lowest({
        skillAllocation: {
          strategy: "explicit",
          skillSequence: [{ coefficientIndex: 0, effectiveSkillRate: 100 }]
        }
      })
    ).toBeNull();
    expect(lowest({ skillAllocation: { strategy: "default", skillEffects: null } })).toBeNull();
    expect(lowest({ skillAllocation: undefined })).toBeNull();
  });

  it("is null for skills that do not fit the team", () => {
    expect(
      lowest({ skillAllocation: { strategy: "default", skillEffects: [100, 50] } })
    ).toBeNull();
    expect(
      lowest({ skillAllocation: { strategy: "default", skillEffects: [100, -5, 0] } })
    ).toBeNull();
    expect(
      lowest({ skillAllocation: { strategy: "default", skillEffects: [100, Number.NaN, 0] } })
    ).toBeNull();
  });

  it("is null when the score leaves the safe integer range", () => {
    expect(lowest({ deckPower: Number.MAX_SAFE_INTEGER })).toBeNull();
  });

  it("orders equal coefficients and equal skills by slot", () => {
    const flat = makeMusicMeta(2, { baseScore: 1, skillScoreSolo: [0.2, 0.2, 0.2, 0, 0, 0] });
    const score = calculateLowestSoloScore(flat, {
      ...valid,
      skillAllocation: { strategy: "default", skillEffects: [50, 50, 50] }
    });
    // 1 + 3 x 0.2 x 0.5 = 1.3
    expect(score).toBe(Math.floor(1.3 * 100_000 * 4));
  });
});

describe("lowest Solo score", () => {
  const record = makeMusicMeta(1, {
    difficulty: "master",
    baseScore: 1,
    skillScoreSolo: [0.127, 0.146, 0.167, 0.19, 0.015, 0.042]
  });
  const inputsFor = (skillEffects: number[]) =>
    makeInputs({
      deckPower: 200_000,
      cardLength: 6,
      skillAllocation: { strategy: "default", skillEffects }
    });
  const highest = (skillEffects: number[]) => {
    const result = calculateJpSoloYield(makeDataset([record]), {
      ...inputsFor(skillEffects),
      musicId: 1,
      difficulty: "master"
    });
    return result.status === "available" ? result.score : null;
  };

  it("equals the highest score when every skill is the same", () => {
    // 1.687 x 800,000 = 1,349,600 on paper; both bounds floor the same sum to one less.
    const equal = [100, 100, 100, 100, 100, 100];
    expect(highest(equal)).toBe(1_349_599);
    expect(calculateLowestSoloScore(record, inputsFor(equal))).toBe(1_349_599);
  });

  it("keeps the leader in the sixth slot and puts the strongest member on the weakest one", () => {
    const skills = [120, 100, 80, 60, 40, 120];
    // Members 120, 100, 80, 60, 40 on 0.015, 0.127, 0.146, 0.167, 0.19; the leader on 0.042:
    // 1 + 0.018 + 0.127 + 0.1168 + 0.1002 + 0.076 + 0.0504 = 1.4884
    expect(calculateLowestSoloScore(record, inputsFor(skills))).toBe(1_190_720);
    expect(highest(skills)).toBeGreaterThan(1_190_720);
  });
});
