import { describe, expect, it } from "vitest";
import common from "../../../../../../packages/i18n-source/sekai-viewer-neo/common.json";
import me from "../../../../../../packages/i18n-source/sekai-viewer-neo/me.json";
import {
  oshiColorByDefault,
  welcomeStepKeys,
  welcomeSteps,
  welcomeStepsFor,
  welcomeTheme
} from "./welcome-steps.js";

const source: Record<string, string> = { ...common, ...me };

describe("welcome steps", () => {
  it("asks for the language first, so the rest reads in it, and reminders last", () => {
    expect(welcomeSteps).toEqual(["language", "servers", "oshi", "reminders"]);
  });

  it("names a question for every step, and a line where one is needed", () => {
    for (const step of welcomeSteps) {
      const { question, line } = welcomeStepKeys[step];
      expect(source[question]).toBeTypeOf("string");
      if (line !== null) expect(source[line]).toBeTypeOf("string");
    }
    expect(welcomeStepKeys.language.line).toBeNull();
    expect(source["welcome.oshiColor"]).toBeTypeOf("string");
  });

  it("leaves reminders out where the browser can't show notifications", () => {
    expect(welcomeStepsFor("default")).toEqual(welcomeSteps);
    expect(welcomeStepsFor("granted")).toEqual(welcomeSteps);
    expect(welcomeStepsFor("denied")).toEqual(["language", "servers", "oshi"]);
    expect(welcomeStepsFor("unsupported")).toEqual(["language", "servers", "oshi"]);
  });
});

describe("welcome theme", () => {
  const miku = { kind: "character", id: 21 } as const;
  const custom = { kind: "custom", hex: "#123456" } as const;

  it("starts on only while the theme is the default one", () => {
    expect(oshiColorByDefault(miku)).toBe(true);
    expect(oshiColorByDefault({ kind: "character", id: 1 })).toBe(false);
    expect(oshiColorByDefault(custom)).toBe(false);
  });

  it("takes the first oshi's color while on", () => {
    expect(welcomeTheme([13, 5], miku, true)).toEqual({ kind: "character", id: 13 });
    expect(welcomeTheme([999, 5], custom, true)).toEqual({ kind: "character", id: 5 });
  });

  it("keeps the theme it found while off or without an oshi", () => {
    expect(welcomeTheme([13], custom, false)).toBe(custom);
    expect(welcomeTheme([], miku, true)).toBe(miku);
  });
});
