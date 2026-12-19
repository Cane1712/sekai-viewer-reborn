import { describe, expect, it, vi } from "vitest";

import type { Live2DController } from "../../Live2DController.js";
import type { Snippet } from "../../../../model/scenario-types.js";
import SimpleSelectable, { parseSimpleSelectableChoices } from "./SimpleSelectable.js";

describe("parseSimpleSelectableChoices", () => {
  it("splits slash-separated 『』-wrapped choices", () => {
    expect(parseSimpleSelectableChoices("『もちろん！』/『いつでも見守ってるよ』")).toEqual([
      "もちろん！",
      "いつでも見守ってるよ"
    ]);
  });

  it("handles choices without brackets", () => {
    expect(parseSimpleSelectableChoices("はい/いいえ")).toEqual(["はい", "いいえ"]);
  });

  it("trims surrounding whitespace and drops empty segments", () => {
    expect(parseSimpleSelectableChoices(" 『 a 』 / 『b』 / / ")).toEqual(["a", "b"]);
  });

  it("returns an empty list for an empty payload", () => {
    expect(parseSimpleSelectableChoices("")).toEqual([]);
  });

  it("asks for no choice when the payload has fewer than two parts", () => {
    expect(parseSimpleSelectableChoices("『もちろん！』")).toEqual([]);
  });
});

describe("SimpleSelectable", () => {
  const run = async (StringVal: string, mode: { fast?: boolean; silent?: boolean } = {}) => {
    const emit = vi.fn();
    const controller = {
      replay_silent: mode.silent ?? false,
      animate: { fast: mode.fast ?? false },
      scenarioData: { SpecialEffectData: [{ StringVal }] },
      events: { emit }
    } as unknown as Live2DController;
    await SimpleSelectable(controller, { ReferenceIndex: 0 } as Snippet);
    return emit;
  };

  it("offers the choices", async () => {
    expect(await run("『a』/『b』")).toHaveBeenCalledWith("selectable", ["a", "b"]);
  });

  it("finishes at once without a choice to make", async () => {
    expect(await run("『a』")).not.toHaveBeenCalled();
  });

  it("takes the choice by itself in skip mode and in silent replays", async () => {
    expect(await run("『a』/『b』", { fast: true })).not.toHaveBeenCalled();
    expect(await run("『a』/『b』", { silent: true })).not.toHaveBeenCalled();
  });
});
