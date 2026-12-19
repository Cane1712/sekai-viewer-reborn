import { describe, expect, it } from "vitest";
import {
  characterOfUnit,
  dayKey,
  expandWeeklyShows,
  mcAssetPath,
  mcTalks,
  mcVoicePath,
  nextShow,
  showsByDay,
  toCheerItems,
  toSetlist,
  toVirtualLive,
  toVirtualLiveShows,
  zoneOffset
} from "./index.js";

// Shaped like `/virtualLives/jp/527` (trimmed).
const rawLive = {
  id: 527,
  name: "Spark the Pulse アフターライブ",
  virtualLiveType: "normal",
  assetbundleName: "vlentrance_00527",
  startAt: 1796018400000,
  endAt: 1796968799000,
  screenMvMusicVocal: { musicId: 716 },
  virtualLiveCharacters: [
    { gameCharacterUnitId: 22, seq: 5 },
    { gameCharacterUnitId: 9, seq: 1 }
  ],
  virtualLiveRewards: [
    {
      virtualLiveType: "normal",
      resourceBox: {
        details: [
          { resourceType: "jewel", resourceQuantity: 300, seq: 2 },
          {
            resourceType: "stamp",
            resourceName: "[スタンプ]冬弥：世界で歌いたい",
            resourceAssetbundleName: "stamp1016",
            resourceQuantity: 1,
            seq: 1
          }
        ]
      }
    }
  ],
  virtualLiveBeginnerSchedules: [
    { dayOfWeek: "monday", startTime: "20:00:00", endTime: "20:14:00" }
  ]
};

describe("toVirtualLive", () => {
  it("reads the live, its performers and rewards", () => {
    const live = toVirtualLive(rawLive);
    expect(live).toMatchObject({
      id: 527,
      type: "normal",
      characterUnitIds: [9, 22],
      screenMusicId: 716,
      weeklyShows: [{ dayOfWeek: 1, start: 1200, end: 1214 }]
    });
    expect(live?.rewards[0].items.map((item) => item.type)).toEqual(["stamp", "jewel"]);
    expect(toVirtualLive({})).toBeNull();
  });

  it("orders shows and the setlist", () => {
    expect(
      toVirtualLiveShows([
        { startAt: 300, endAt: 400 },
        { startAt: 100, endAt: 200 },
        { startAt: null, endAt: 1 }
      ])
    ).toEqual([
      { startAt: 100, endAt: 200 },
      { startAt: 300, endAt: 400 }
    ]);
    expect(
      toSetlist([
        { id: 2, seq: 2, virtualLiveSetlistType: "music", musicId: 679, musicVocalId: 1793 },
        {
          id: 3,
          seq: 3,
          virtualLiveSetlistType: "mc_timeline",
          musicId: 679,
          assetbundleName: "mc_ev_wonder_26_2"
        },
        { id: 1, seq: 1, virtualLiveSetlistType: "mc", assetbundleName: "mc_release_01_1" },
        { id: 4, seq: 4, virtualLiveSetlistType: "mc", assetbundleName: "../x" }
      ])
    ).toEqual([
      {
        id: 1,
        kind: "mc",
        musicId: null,
        musicVocalId: null,
        mc: { format: "scenario", assetBundleName: "mc_release_01_1" }
      },
      { id: 2, kind: "song", musicId: 679, musicVocalId: 1793, mc: null },
      {
        id: 3,
        kind: "mc",
        musicId: null,
        musicVocalId: null,
        mc: { format: "timeline", assetBundleName: "mc_ev_wonder_26_2" }
      },
      { id: 4, kind: "mc", musicId: null, musicVocalId: null, mc: null }
    ]);
  });

  it("builds the MC script and voice paths", () => {
    expect(mcAssetPath("scenario", "mc_release_01_1")).toBe(
      "virtual_live/mc/scenario/mc_release_01_1/mc_release_01_1.asset"
    );
    expect(mcAssetPath("timeline", "mc_5th_vlmessage_11")).toBe(
      "virtual_live/mc/timeline/mc_5th_vlmessage_11/mc_5th_vlmessage_11.playable"
    );
    expect(mcVoicePath("mc_release_01_1", "voice_mc_release_01_1_01_21_piapro")).toBe(
      "virtual_live/mc/voice/mc_release_01_1/voice_mc_release_01_1_01_21_piapro.mp3"
    );
  });

  it("reads the spoken lines of an MC scenario, in time order", () => {
    // Shaped like JP `mc_release_01_1.asset` (trimmed).
    const scenario = {
      m_Name: "mc_release_01_1",
      characterTalkEvents: [
        {
          Time: 18,
          Character3dId: 21,
          Serif: "ふふ。この場所に来てもらうのは2回目だね",
          VoiceKey: "voice_mc_release_01_1_02_21_piapro"
        },
        {
          Time: 10.5,
          Character3dId: 21,
          Serif: "みんな、わたし達のステージへようこそ！　",
          VoiceKey: "voice_mc_release_01_1_01_21_piapro"
        },
        { Time: 20, Character3dId: -1, Serif: "", VoiceKey: "" },
        { Time: 18, Character3dId: 27, Serif: "うん！", VoiceKey: "../bad" }
      ],
      characterMotionEvents: [{ Time: 0, Character3dId: 21, MotionKey: "w_normal_wait_02" }]
    };
    expect(mcTalks(scenario, "scenario")).toEqual([
      {
        time: 10.5,
        character3dId: 21,
        name: null,
        text: "みんな、わたし達のステージへようこそ！",
        voiceKey: "voice_mc_release_01_1_01_21_piapro"
      },
      {
        time: 18,
        character3dId: 21,
        name: null,
        text: "ふふ。この場所に来てもらうのは2回目だね",
        voiceKey: "voice_mc_release_01_1_02_21_piapro"
      },
      { time: 18, character3dId: 27, name: null, text: "うん！", voiceKey: null }
    ]);
  });

  it("reads the spoken lines of an MC timeline, naming speakers from its cast", () => {
    // Shaped like JP `mc_ev_wonder_26_1.playable` (trimmed).
    const timeline = {
      m_Name: "mc_ev_wonder_26_1",
      __timelineParse: {
        version: 1,
        meta: {
          characters: [
            { characterId: 40, character3dId: 40, name: "レン" },
            { characterId: 1180, character3dId: 1180, name: "司" }
          ]
        },
        events: [
          { type: "comment", start: 1, comment: "照れ" },
          {
            type: "talk",
            start: 14.48,
            character: "レン",
            serif: "あ！　司くん達だ！\nお～い！",
            cueName: "voice_mc_ev_wonder_26_MC_02_23_wonder"
          },
          {
            type: "talk",
            start: 10.08,
            character: "司",
            serif: "お～い！！\nレン、カイト～！",
            cueName: "voice_mc_ev_wonder_26_MC_01_13"
          },
          { type: "talk", start: 20, character: "観客", serif: "わー！" },
          { type: "motion", start: 0, character: "司" }
        ]
      }
    };
    expect(mcTalks(timeline, "timeline")).toEqual([
      {
        time: 10.08,
        character3dId: 1180,
        name: "司",
        text: "お～い！！\nレン、カイト～！",
        voiceKey: "voice_mc_ev_wonder_26_MC_01_13"
      },
      {
        time: 14.48,
        character3dId: 40,
        name: "レン",
        text: "あ！　司くん達だ！\nお～い！",
        voiceKey: "voice_mc_ev_wonder_26_MC_02_23_wonder"
      },
      { time: 20, character3dId: null, name: "観客", text: "わー！", voiceKey: null }
    ]);
    expect(mcTalks(null, "timeline")).toEqual([]);
    expect(mcTalks({ characterTalkEvents: [] }, "timeline")).toEqual([]);
  });

  it("lists the cheer items anyone can throw, cheapest first", () => {
    const items = toCheerItems([
      { id: 5, name: "レーザー", costVirtualCoin: 450, virtualItemCategory: "spread", seq: 150 },
      { id: 1, name: "紙吹雪", costVirtualCoin: 30, virtualItemCategory: "normal", seq: 10 },
      { id: 19, name: "鳴り響くギター", costVirtualCoin: 300, gameCharacterUnitId: 1 },
      { id: 222, name: "一歌応援うちわ", costVirtualCoin: 300, virtualItemType: "user_owned" }
    ]);
    expect(items.map((item) => [item.id, item.venueWide, item.special])).toEqual([
      [1, false, false],
      [19, false, true],
      [5, true, false]
    ]);
  });

  it("maps game character units to characters", () => {
    expect(characterOfUnit(9)).toBe(9);
    expect(characterOfUnit(27)).toBe(21);
    expect(characterOfUnit(31)).toBe(21);
    expect(characterOfUnit(32)).toBe(22);
    expect(characterOfUnit(56)).toBe(26);
    expect(characterOfUnit(57)).toBeNull();
  });
});

describe("show times", () => {
  // 2026-12-14 (a Monday) 12:00 in Japan.
  const mondayNoonJst = Date.UTC(2026, 11, 14, 3);

  it("knows a zone's offset and calendar day", () => {
    expect(zoneOffset(mondayNoonJst, "Asia/Tokyo")).toBe(540);
    expect(zoneOffset(Date.UTC(2026, 6, 1), "America/Los_Angeles")).toBe(-420);
    expect(dayKey(Date.UTC(2026, 11, 14, 16), "Asia/Tokyo")).toBe("2026-12-15");
    expect(dayKey(Date.UTC(2026, 11, 14, 16), "UTC")).toBe("2026-12-14");
  });

  it("expands a weekly schedule into show times", () => {
    const shows = expandWeeklyShows(
      [{ dayOfWeek: 1, start: 20 * 60, end: 20 * 60 + 14 }],
      mondayNoonJst,
      8,
      "Asia/Tokyo"
    );
    expect(shows).toEqual([
      { startAt: Date.UTC(2026, 11, 14, 11), endAt: Date.UTC(2026, 11, 14, 11, 14) },
      { startAt: Date.UTC(2026, 11, 21, 11), endAt: Date.UTC(2026, 11, 21, 11, 14) }
    ]);
  });

  it("places a show right after a daylight-saving change at the right instant", () => {
    // Los Angeles moves to PDT (UTC−7) at 02:00 on Sunday 2027-03-14; 05:00 is 12:00 UTC.
    const shows = expandWeeklyShows(
      [{ dayOfWeek: 0, start: 5 * 60, end: 5 * 60 + 30 }],
      Date.UTC(2027, 2, 13, 20),
      2,
      "America/Los_Angeles"
    );
    expect(shows[0]?.startAt).toBe(Date.UTC(2027, 2, 14, 12));
  });

  it("finds the next show and groups shows by day", () => {
    const shows = [
      { startAt: Date.UTC(2026, 11, 14, 10), endAt: Date.UTC(2026, 11, 14, 10, 10) },
      { startAt: Date.UTC(2026, 11, 14, 16), endAt: Date.UTC(2026, 11, 14, 16, 10) }
    ];
    expect(nextShow(shows, Date.UTC(2026, 11, 14, 10, 5))).toBe(shows[0]);
    expect(nextShow(shows, Date.UTC(2026, 11, 14, 11))).toBe(shows[1]);
    expect(nextShow(shows, Date.UTC(2026, 11, 15))).toBeNull();
    expect(showsByDay(shows, "Asia/Tokyo").map((day) => [day.day, day.shows.length])).toEqual([
      ["2026-12-14", 1],
      ["2026-12-15", 1]
    ]);
  });
});
