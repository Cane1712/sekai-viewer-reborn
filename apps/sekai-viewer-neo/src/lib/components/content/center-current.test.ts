// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { centerCurrent, centredLeft } from "./center-current.js";

const rect = (left: number, width: number): DOMRect =>
  ({ left, width, right: left + width, top: 0, bottom: 10, height: 10, x: left, y: 0 }) as DOMRect;

/** A strip 300 px wide holding chips 100 px apart, with chip `current` selected. */
const strip = (current: number, scrollWidth = 1000) => {
  const node = document.createElement("div");
  for (let i = 0; i < 10; i += 1) {
    const chip = document.createElement("button");
    chip.setAttribute("aria-selected", String(i === current));
    chip.getBoundingClientRect = () => rect(i * 100 - node.scrollLeft, 80);
    node.append(chip);
  }
  node.getBoundingClientRect = () => rect(0, 300);
  Object.defineProperty(node, "scrollWidth", { value: scrollWidth });
  Object.defineProperty(node, "clientWidth", { value: 300 });
  const scrollTo = vi.fn((options: ScrollToOptions) => (node.scrollLeft = options.left ?? 0));
  node.scrollTo = scrollTo as unknown as typeof node.scrollTo;
  document.body.append(node);
  return { node, scrollTo };
};

const select = (node: HTMLElement, index: number): void =>
  [...node.children].forEach((chip, i) => chip.setAttribute("aria-selected", String(i === index)));

afterEach(() => {
  document.body.replaceChildren();
  delete document.documentElement.dataset.motion;
});

describe("centredLeft", () => {
  it("puts the chip's middle on the strip's middle", () => {
    expect(centredLeft(rect(10, 300), rect(510, 80), 200)).toBe(200 + 500 - 110);
  });
});

describe("centerCurrent", () => {
  it("centres the selected chip at once when the strip appears", () => {
    const { node, scrollTo } = strip(6);
    centerCurrent(node, "six");
    expect(scrollTo).toHaveBeenCalledWith({ left: 600 - 110, behavior: "instant" });
  });

  it("leaves a strip that fits alone", () => {
    const { node, scrollTo } = strip(6, 300);
    centerCurrent(node, "six");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("follows a switch, and only a switch", async () => {
    const { node, scrollTo } = strip(0);
    const action = centerCurrent(node, "zero");
    select(node, 8);
    action.update("eight");
    await Promise.resolve();
    await Promise.resolve();
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 800 - 110 }));
    const calls = scrollTo.mock.calls.length;
    action.update("eight");
    await Promise.resolve();
    expect(scrollTo.mock.calls.length).toBe(calls);
  });

  it("also finds the link to the page in view", () => {
    const node = document.createElement("ul");
    const link = document.createElement("a");
    link.setAttribute("aria-current", "page");
    link.getBoundingClientRect = () => rect(700, 60);
    node.append(link);
    node.getBoundingClientRect = () => rect(0, 300);
    Object.defineProperty(node, "scrollWidth", { value: 900 });
    Object.defineProperty(node, "clientWidth", { value: 300 });
    const scrollTo = vi.fn();
    node.scrollTo = scrollTo as unknown as typeof node.scrollTo;
    centerCurrent(node, "x");
    expect(scrollTo).toHaveBeenCalledWith({ left: 700 - 120, behavior: "instant" });
  });

  it("centres a pressed chip too", () => {
    const { node, scrollTo } = strip(-1);
    node.children[6]?.setAttribute("aria-pressed", "true");
    centerCurrent(node, 6);
    expect(scrollTo).toHaveBeenCalledWith({ left: 600 - 110, behavior: "instant" });
  });
});
