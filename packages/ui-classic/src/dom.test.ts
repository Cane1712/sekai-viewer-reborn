import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { focusTrap } from "./dom";

const tab = (target: Element, shiftKey = false): KeyboardEvent => {
  const event = new KeyboardEvent("keydown", {
    key: "Tab",
    shiftKey,
    bubbles: true,
    cancelable: true
  });
  target.dispatchEvent(event);
  return event;
};

describe("focusTrap", () => {
  let root: HTMLElement;

  beforeEach(() => {
    // jsdom has no layout; every element counts as visible unless it is `display: none`.
    vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
      const hidden = this instanceof HTMLElement && this.style.display === "none";
      return { length: hidden ? 0 : 1 } as DOMRectList;
    });
    root = document.createElement("div");
    document.body.append(root);
  });

  afterEach(() => root.remove());

  it("wraps from the last tab stop, past elements Tab does not reach", async () => {
    root.innerHTML = `
      <button id="a">A</button>
      <input id="b" />
      <button id="script-only" tabindex="-1">C</button>
      <button disabled>D</button>
      <fieldset disabled><button>E</button></fieldset>
      <div inert><button>F</button></div>
      <button style="display: none">G</button>`;
    const trap = focusTrap(root);
    await Promise.resolve();
    const first = root.querySelector<HTMLElement>("#a")!;
    const last = root.querySelector<HTMLElement>("#b")!;
    expect(document.activeElement).toBe(first);

    last.focus();
    const forward = tab(last);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    const backward = tab(first, true);
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    first.focus();
    const inside = tab(first);
    expect(inside.defaultPrevented).toBe(false);
    trap.destroy();
  });

  it("keeps focus in place when nothing inside is a tab stop", async () => {
    root.innerHTML = `<button tabindex="-1">Only by script</button>`;
    const trap = focusTrap(root);
    await Promise.resolve();
    expect(document.activeElement).toBe(root);
    expect(tab(root).defaultPrevented).toBe(true);
    trap.destroy();
  });
});
