import { describe, expect, it } from "vitest";
import common from "../../../../../../packages/i18n-source/sekai-viewer-neo/common.json";
import me from "../../../../../../packages/i18n-source/sekai-viewer-neo/me.json";
import { welcomeStepKeys, welcomeSteps } from "./welcome-steps.js";

const source: Record<string, string> = { ...common, ...me };

describe("welcome steps", () => {
  it("asks for the language first, so the rest reads in it", () => {
    expect(welcomeSteps).toEqual(["language", "servers", "oshi"]);
  });

  it("names a question for every step, and a line where one is needed", () => {
    for (const step of welcomeSteps) {
      const { question, line } = welcomeStepKeys[step];
      expect(source[question]).toBeTypeOf("string");
      if (line !== null) expect(source[line]).toBeTypeOf("string");
    }
    expect(welcomeStepKeys.language.line).toBeNull();
  });
});
