import type { MasterApi } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import {
  loadCharacterPage,
  parseCharacterTab,
  toCharacterInfo,
  toCharacterProfile
} from "./characters.js";

const profileBody = {
  birthday: "5月9日",
  characterVoice: "礒部花凜",
  height: "160cm",
  hobby: "ファッション・メイク動画視\n聴、ビーズ作り",
  introduction: "  自己紹介。  ",
  school: "",
  schoolYear: "２ーB",
  weak: null
};

const miku = {
  id: 21,
  firstName: "初音",
  firstNameRuby: "はつね",
  givenName: "ミク",
  givenNameRuby: "みく",
  firstNameEnglish: "HATSUNE",
  givenNameEnglish: "MIKU",
  unit: "piapro",
  supportUnitType: "full"
};

const mikuUnits = ["piapro", "light_sound", "idol", "street", "theme_park", "school_refusal"].map(
  (unit, index) => ({ id: 21 + index, gameCharacterId: 21, unit, colorCode: "#33ccbb" })
);

/** A fake API: the profile and character at their paths, an empty list everywhere else. */
const fakeApi = (paths: string[] = []): MasterApi => ({
  get: (path) => {
    paths.push(path);
    const list = (items: unknown[]) => ({
      items,
      pagination: { page: 1, total: items.length, total_pages: 1, has_next: false }
    });
    if (path.endsWith("/profile")) return Promise.resolve(profileBody);
    if (/^gameCharacters\/\w+\/\d+$/.test(path)) return Promise.resolve(miku);
    if (path.startsWith("gameCharacterUnits/")) return Promise.resolve(list(mikuUnits));
    return Promise.resolve(list([]));
  }
});

describe("parseCharacterTab", () => {
  it("opens the profile without a tab and keeps the other tabs' URLs", () => {
    expect(parseCharacterTab(null)).toBe("profile");
    expect(parseCharacterTab("unknown")).toBe("profile");
    expect(parseCharacterTab("profile")).toBe("profile");
    for (const tab of ["cards", "songs", "story", "events"]) {
      expect(parseCharacterTab(tab)).toBe(tab);
    }
  });
});

describe("toCharacterProfile", () => {
  it("joins broken lines with a space outside Japanese and Chinese text", () => {
    expect(toCharacterProfile({ hobby: "Making  \n\n  bead art\n作り" }).hobby).toBe(
      "Making bead art 作り"
    );
  });

  it("keeps line breaks and turns missing or blank values into null", () => {
    expect(toCharacterProfile(profileBody)).toEqual({
      introduction: "自己紹介。",
      birthday: "5月9日",
      height: "160cm",
      school: null,
      schoolYear: "２ーB",
      characterVoice: "礒部花凜",
      hobby: "ファッション・メイク動画視聴、ビーズ作り",
      specialSkill: null,
      favoriteFood: null,
      hatedFood: null,
      weak: null
    });
  });
});

describe("toCharacterInfo", () => {
  it("reads the name with its reading and a Virtual Singer's other units", () => {
    expect(toCharacterInfo(miku, mikuUnits)).toEqual({
      name: [
        { text: "初音", ruby: "はつね" },
        { text: "ミク", ruby: "みく" }
      ],
      englishName: "HATSUNE MIKU",
      supportUnits: ["light_sound", "idol", "street", "theme_park", "school_refusal"]
    });
  });

  it("leaves out an English name that only repeats the name, and empty parts", () => {
    expect(
      toCharacterInfo({
        id: 26,
        firstName: null,
        givenName: "KAITO",
        givenNameEnglish: "KAITO",
        unit: "piapro"
      })
    ).toEqual({ name: [{ text: "KAITO", ruby: null }], englishName: null, supportUnits: [] });
  });
});

describe("loadCharacterPage", () => {
  it("asks for the character, and a Virtual Singer's units, only on the profile tab", async () => {
    const paths: string[] = [];
    const page = await loadCharacterPage(fakeApi(paths), "jp", {
      id: 21,
      rarity: null,
      tab: "profile"
    });
    expect(page.character?.supportUnits).toHaveLength(5);
    expect(paths).toContain("gameCharacters/jp/21");
    expect(paths).toContain("gameCharacterUnits/jp/list");

    const member: string[] = [];
    await loadCharacterPage(fakeApi(member), "jp", { id: 5, rarity: null, tab: "profile" });
    expect(member).toContain("gameCharacters/jp/5");
    expect(member.some((path) => path.startsWith("gameCharacterUnits/"))).toBe(false);

    const cards: string[] = [];
    const cardsPage = await loadCharacterPage(fakeApi(cards), "jp", {
      id: 21,
      rarity: null,
      tab: "cards"
    });
    expect(cardsPage.character).toBeNull();
    expect(cards.some((path) => /^gameCharacter(s|Units)\/\w+\/(\d+|list)$/.test(path))).toBe(
      false
    );
  });

  it("passes the profile only to the profile tab", async () => {
    const query = { id: 5, rarity: null };
    const profile = await loadCharacterPage(fakeApi(), "jp", { ...query, tab: "profile" });
    expect(profile.profile).toMatchObject({ birthday: "5月9日", introduction: "自己紹介。" });
    expect(profile.birthday).toEqual({ month: 5, day: 9 });

    const cards = await loadCharacterPage(fakeApi(), "jp", { ...query, tab: "cards" });
    expect(cards.profile).toBeNull();
    expect(cards.birthday).toEqual({ month: 5, day: 9 });
  });
});
