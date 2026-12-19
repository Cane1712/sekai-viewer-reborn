// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectOrigin, fxOn, motionOn, motionScale } from "./motion-on.js";

const root = document.documentElement;

beforeEach(() => {
  delete root.dataset.motion;
  delete root.dataset.fx;
  root.style.removeProperty("--motion-scale");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  (document.activeElement as HTMLElement | null)?.blur();
  document.body.replaceChildren();
});

describe("motionOn", () => {
  it("is on only with data-motion=full", () => {
    expect(motionOn()).toBe(false);
    root.dataset.motion = "off";
    expect(motionOn()).toBe(false);
    root.dataset.motion = "full";
    expect(motionOn()).toBe(true);
  });

  it("is off without a document", () => {
    vi.stubGlobal("document", undefined);
    expect(motionOn()).toBe(false);
  });
});

describe("fxOn", () => {
  it("needs motion on and the effect listed in data-fx", () => {
    root.dataset.fx = "hits notes";
    expect(fxOn("hits")).toBe(false);
    root.dataset.motion = "full";
    expect(fxOn("hits")).toBe(true);
    expect(fxOn("notes")).toBe(true);
    expect(fxOn("reveal")).toBe(false);
  });

  it("is off with no data-fx", () => {
    root.dataset.motion = "full";
    expect(fxOn("hits")).toBe(false);
  });
});

describe("motionScale", () => {
  it("reads --motion-scale", () => {
    root.style.setProperty("--motion-scale", "1.5");
    expect(motionScale()).toBe(1.5);
  });

  it("is 1 when unset, zero, negative or not a number", () => {
    expect(motionScale()).toBe(1);
    for (const value of ["0", "-2", "abc"]) {
      root.style.setProperty("--motion-scale", value);
      expect(motionScale()).toBe(1);
    }
  });

  it("is 1 without a document", () => {
    vi.stubGlobal("document", undefined);
    expect(motionScale()).toBe(1);
  });
});

describe("effectOrigin", () => {
  const press = (x: number, y: number): void => {
    window.dispatchEvent(new MouseEvent("pointerdown", { clientX: x, clientY: y }));
  };

  it("starts at the last press when it was just now", () => {
    press(40, 50);
    const stamp = performance.now();
    expect(effectOrigin(stamp)).toEqual({ x: 40, y: 50 });
  });

  it("starts at the centre of the focused element when the press is old", () => {
    press(40, 50);
    const button = document.createElement("button");
    document.body.append(button);
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue({
      left: 100,
      top: 200,
      width: 20,
      height: 10
    } as DOMRect);
    button.focus();
    expect(effectOrigin(1e15)).toEqual({ x: 110, y: 205 });
  });

  it("starts at the viewport centre when nothing is focused", () => {
    press(1, 1);
    expect(effectOrigin(1e15)).toEqual({
      x: innerWidth / 2,
      y: innerHeight / 2
    });
  });
});
