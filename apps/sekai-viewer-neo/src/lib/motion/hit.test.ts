// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { burst, hit, MAX_HITS, prepareHits } from "./hit.js";

const root = document.documentElement;
const layer = (): HTMLElement | null => document.querySelector(".hit-layer");

beforeEach(() => {
  root.dataset.motion = "full";
  root.dataset.fx = "hits";
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete root.dataset.motion;
  delete root.dataset.fx;
  layer()?.remove();
  document.body.replaceChildren();
});

describe("burst", () => {
  it("draws nothing when the hits effect is off", () => {
    root.dataset.fx = "notes";
    burst(1, 2);
    expect(layer()).toBeNull();
  });

  it("draws a ring and four shards at the point, in the given tone", () => {
    burst(12, 34, "light");
    const hits = layer()?.querySelectorAll<HTMLElement>(".hit") ?? [];
    expect(hits).toHaveLength(1);
    expect(hits[0].dataset.tone).toBe("light");
    expect(hits[0].style.translate).toBe("12px 34px");
    expect(hits[0].querySelectorAll("i")).toHaveLength(5);
    expect(hits[0].querySelectorAll(".hit-ring")).toHaveLength(1);
    expect(layer()?.getAttribute("aria-hidden")).toBe("true");
  });

  it("reuses one layer and keeps at most MAX_HITS, dropping the oldest", () => {
    for (let i = 0; i < MAX_HITS + 2; i += 1) burst(i, 0);
    expect(document.querySelectorAll(".hit-layer")).toHaveLength(1);
    const hits = [...(layer()?.querySelectorAll<HTMLElement>(".hit") ?? [])];
    expect(hits).toHaveLength(MAX_HITS);
    expect(hits[0].style.translate).toBe("2px 0px");
  });

  it("recreates the layer when it was removed from the page", () => {
    burst(0, 0);
    layer()?.remove();
    burst(1, 1);
    expect(layer()?.querySelectorAll(".hit")).toHaveLength(1);
  });

  it("removes a hit when its ring animation ends", () => {
    burst(0, 0);
    layer()?.querySelector(".hit-ring")?.dispatchEvent(new Event("animationend"));
    expect(layer()?.querySelectorAll(".hit")).toHaveLength(0);
  });

  it("removes a hit after a second if the animation never ran", () => {
    vi.useFakeTimers();
    burst(0, 0);
    vi.advanceTimersByTime(999);
    expect(layer()?.querySelectorAll(".hit")).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(layer()?.querySelectorAll(".hit")).toHaveLength(0);
  });
});

describe("prepareHits", () => {
  it("creates the layer when the browser is idle", () => {
    const idle = vi.fn((callback: () => void) => callback());
    vi.stubGlobal("requestIdleCallback", idle);
    window.requestIdleCallback = idle as never;
    prepareHits();
    expect(idle).toHaveBeenCalledOnce();
    expect(layer()).not.toBeNull();
  });

  it("falls back to a timer without requestIdleCallback", () => {
    vi.useFakeTimers();
    const saved = window.requestIdleCallback;
    // @ts-expect-error simulating Safari
    window.requestIdleCallback = undefined;
    try {
      prepareHits();
      expect(layer()).toBeNull();
      vi.advanceTimersByTime(200);
      expect(layer()).not.toBeNull();
    } finally {
      window.requestIdleCallback = saved;
    }
  });
});

describe("hit action", () => {
  const pointer = (node: HTMLElement, button: number, x: number, y: number): void => {
    node.dispatchEvent(
      new MouseEvent("pointerdown", { button, clientX: x, clientY: y, bubbles: true })
    );
  };

  it("bursts where the primary button is pressed", () => {
    const node = document.createElement("button");
    hit(node);
    pointer(node, 0, 5, 6);
    pointer(node, 2, 7, 8);
    const hits = layer()?.querySelectorAll<HTMLElement>(".hit") ?? [];
    expect(hits).toHaveLength(1);
    expect(hits[0].style.translate).toBe("5px 6px");
    expect(hits[0].dataset.tone).toBe("hi");
  });

  it("bursts from the centre when Enter or Space activates it, and ignores other keys", () => {
    const node = document.createElement("button");
    vi.spyOn(node, "getBoundingClientRect").mockReturnValue({
      left: 10,
      top: 20,
      width: 30,
      height: 40
    } as DOMRect);
    hit(node);
    node.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    expect(layer()).toBeNull();
    node.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    node.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    const hits = layer()?.querySelectorAll<HTMLElement>(".hit") ?? [];
    expect(hits).toHaveLength(2);
    expect(hits[0].style.translate).toBe("25px 40px");
  });

  it("changes tone on update, back to hi by default", () => {
    const node = document.createElement("button");
    const action = hit(node, "light");
    pointer(node, 0, 0, 0);
    action.update("light");
    pointer(node, 0, 1, 1);
    action.update();
    pointer(node, 0, 2, 2);
    const tones = [...(layer()?.querySelectorAll<HTMLElement>(".hit") ?? [])].map(
      (each) => each.dataset.tone
    );
    expect(tones).toEqual(["light", "light", "hi"]);
  });

  it("stops listening on destroy", () => {
    const node = document.createElement("button");
    const action = hit(node);
    action.destroy();
    pointer(node, 0, 1, 1);
    node.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(layer()).toBeNull();
  });
});
