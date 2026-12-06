import { cleanup, configure, fireEvent, render, waitFor, within } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OnboardingDialog from "./OnboardingDialog.svelte";

// The tour waits on animation frames, which jsdom schedules on timers. Under CPU load
// (turbo runs every package in parallel) the first mount can outlast the default 1 s.
configure({ asyncUtilTimeout: 4000 });

const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    }
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      if (!this.open) return;
      this.open = false;
      queueMicrotask(() => this.dispatchEvent(new Event("close")));
    }
  });
});

afterEach(() => {
  cleanup();
  document.querySelectorAll("[data-onboarding-target]").forEach((element) => element.remove());
  vi.unstubAllGlobals();
  if (originalShowModal)
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", originalShowModal);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  if (originalClose) Object.defineProperty(HTMLDialogElement.prototype, "close", originalClose);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

type TourStep = {
  icon: string;
  title: string;
  description: string;
  target?: string;
  link?: { label: string; href: string };
};

const createTour = (
  resolveTarget?: (target: string) => HTMLElement | readonly HTMLElement[] | null,
  overrides: {
    steps?: TourStep[];
    skipLabel?: string;
    progressLabel?: string;
    fallbackFocus?: () => HTMLElement | null;
    bottomReserve?: () => number;
    onStepChange?: (stepIndex: number) => void | Promise<void>;
  } = {}
) => {
  const callbacks = {
    onComplete: vi.fn(),
    onClose: vi.fn(),
    onStepChange: vi.fn<(stepIndex: number) => void | Promise<void>>()
  };
  const result = render(OnboardingDialog, {
    open: true,
    title: "Tour",
    progressLabel: "Step {current} of {total}",
    previousLabel: "Previous",
    nextLabel: "Next",
    finishLabel: "Finish",
    closeLabel: "Close",
    spotlightLabel: "Next: {title}",
    steps: ["home", "navigation", "settings", "region", "theme", "language"].map((target) => ({
      icon: "mdi:cog-outline",
      title: target,
      description: `About ${target}`,
      target
    })),
    ...callbacks,
    resolveTarget,
    ...overrides
  });
  const dialog = result.container.querySelector("dialog")!;
  return { ...result, callbacks, dialog, controls: within(dialog) };
};

const coachPosition = (dialog: HTMLDialogElement) => {
  const coach = dialog.querySelector<HTMLElement>(".onboarding-tour-coach")!;
  const match = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(coach.style.transform);
  expect(match).not.toBeNull();
  return { x: Number(match![1]), y: Number(match![2]), width: parseFloat(coach.style.width) };
};

const createMeasuredTourTarget = () => {
  const target = document.createElement("input");
  target.type = "checkbox";
  target.dataset.onboardingTarget = "home";
  document.body.append(target);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement
  ) {
    return this === target ? new DOMRect(40, 60, 180, 44) : new DOMRect(0, 0, 320, 220);
  });
  return target;
};

const createMeasuredTour = () => {
  const target = createMeasuredTourTarget();
  return { ...createTour(() => target), target };
};

describe("spotlight onboarding", () => {
  it("advances one step through the accessible highlight without activating the underlying input", async () => {
    const { dialog, controls, callbacks, target } = createMeasuredTour();
    const underlyingClick = vi.fn();
    target.addEventListener("click", underlyingClick);
    await waitFor(() => expect(controls.getByRole("button", { name: "Next: home" })).toBeTruthy());
    const spotlight = controls.getByRole("button", { name: "Next: home" });
    expect(controls.getAllByRole("button", { name: /^Next$/ })).toHaveLength(1);
    await fireEvent.click(spotlight);
    expect(callbacks.onStepChange.mock.calls.map(([index]) => index)).toEqual([0, 1]);
    expect(controls.getByRole("heading").textContent).toBe("navigation");
    expect(underlyingClick).not.toHaveBeenCalled();
    expect(target.checked).toBe(false);
    expect(callbacks.onClose).not.toHaveBeenCalled();
    expect(callbacks.onComplete).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
    expect(document.activeElement).toBe(controls.getByRole("button", { name: /^Next$/ }));
  });

  it("ignores scrim, background, dialog and coach-description clicks", async () => {
    const { dialog, controls, callbacks, target } = createMeasuredTour();
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const surfaces = [
      dialog,
      dialog.querySelector(".onboarding-tour-background")!,
      ...dialog.querySelectorAll(".onboarding-tour-scrim"),
      dialog.querySelector<HTMLElement>(".onboarding-tour-coach")!,
      dialog.querySelector(".onboarding-tour-coach p")!
    ];
    for (const surface of surfaces) await fireEvent.click(surface);
    expect(callbacks.onStepChange.mock.calls.map(([index]) => index)).toEqual([0]);
    expect(callbacks.onClose).not.toHaveBeenCalled();
    expect(callbacks.onComplete).not.toHaveBeenCalled();
    expect(controls.queryByRole("button", { name: "Skip" })).toBeNull();
    expect(target.checked).toBe(false);
    expect(dialog.open).toBe(true);
  });

  it("leaves final highlight clicks inert and completes exactly once only through Finish", async () => {
    const { dialog, controls, callbacks } = createMeasuredTour();
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    for (let index = 1; index < 6; index += 1)
      await fireEvent.click(controls.getByRole("button", { name: /^Next$/ }));
    const finalHighlight = dialog.querySelector<HTMLButtonElement>(".onboarding-tour-spotlight")!;
    expect(finalHighlight.disabled).toBe(true);
    await fireEvent.click(finalHighlight);
    expect(callbacks.onComplete).not.toHaveBeenCalled();
    expect(callbacks.onClose).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
    const finish = controls.getByRole("button", { name: "Finish" });
    await fireEvent.click(finish);
    await fireEvent.click(finish);
    await waitFor(() => expect(dialog.open).toBe(false));
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
    expect(callbacks.onClose).not.toHaveBeenCalled();
  });

  it("ignores stale highlight clicks throughout asynchronous target preparation", async () => {
    const { dialog, controls, callbacks } = createMeasuredTour();
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const spotlight = dialog.querySelector<HTMLButtonElement>(".onboarding-tour-spotlight")!;
    let ready = () => {};
    callbacks.onStepChange.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          ready = resolve;
        })
    );
    await fireEvent.click(spotlight);
    expect(spotlight.disabled).toBe(true);
    await fireEvent.click(spotlight);
    await fireEvent.click(spotlight);
    expect(callbacks.onStepChange.mock.calls.map(([index]) => index)).toEqual([0, 1]);
    expect(controls.getByRole("heading").textContent).toBe("navigation");
    expect(callbacks.onClose).not.toHaveBeenCalled();
    ready();
    await waitFor(() => expect(spotlight.disabled).toBe(false));
    await fireEvent.click(spotlight);
    expect(callbacks.onStepChange).toHaveBeenLastCalledWith(2);
  });

  it("ignores a moving rectangle until its CSS geometry transition has settled", async () => {
    const { dialog, callbacks } = createMeasuredTour();
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const spotlight = dialog.querySelector<HTMLButtonElement>(".onboarding-tour-spotlight")!;
    let moving = true;
    Object.defineProperty(spotlight, "getAnimations", {
      value: () => (moving ? [{ playState: "running" }] : [])
    });
    await fireEvent.click(spotlight);
    expect(callbacks.onStepChange.mock.calls.map(([index]) => index)).toEqual([0]);
    moving = false;
    await fireEvent.click(spotlight);
    expect(callbacks.onStepChange).toHaveBeenLastCalledWith(1);
  });

  it("closes on Escape exactly once without letting other Escape handlers run", async () => {
    const { dialog, callbacks } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    const lowerEscape = vi.fn();
    document.addEventListener("keydown", lowerEscape);
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    dialog.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(lowerEscape).not.toHaveBeenCalled();
    // A native cancel that still arrives is absorbed by the same close.
    const cancel = new Event("cancel", { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    await waitFor(() => expect(callbacks.onClose).toHaveBeenCalledTimes(1));
    expect(dialog.open).toBe(false);
    expect(callbacks.onComplete).not.toHaveBeenCalled();
    document.removeEventListener("keydown", lowerEscape);
  });

  it("does not advance or dismiss on any fallback surface when a target is unavailable", async () => {
    const { dialog, callbacks } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    await fireEvent.click(dialog.querySelector(".onboarding-tour-background-fallback")!);
    await fireEvent.click(dialog.querySelector(".onboarding-tour-coach p")!);
    await fireEvent.click(dialog);
    expect(callbacks.onStepChange.mock.calls.map(([index]) => index)).toEqual([0]);
    expect(callbacks.onClose).not.toHaveBeenCalled();
    expect(callbacks.onComplete).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
  });

  it("includes the advance target in the Tab trap and transfers focus to Next on activation", async () => {
    const { dialog, controls } = createMeasuredTour();
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const spotlight = dialog.querySelector<HTMLButtonElement>(".onboarding-tour-spotlight")!;
    const next = controls.getByRole("button", { name: /^Next$/ });
    const close = controls.getByRole("button", { name: "Close" });
    next.focus();
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })
    );
    expect(document.activeElement).toBe(spotlight);
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })
    );
    expect(document.activeElement).toBe(close);
    spotlight.focus();
    await fireEvent.click(spotlight, { detail: 0 });
    expect(document.activeElement).toBe(next);
  });

  it.each(["parent-close", "destroy"])(
    "removes keyboard interception after %s without user notification",
    async (mode) => {
      const { dialog, callbacks, rerender, unmount, target } = createMeasuredTour();
      await waitFor(() => expect(dialog.open).toBe(true));
      if (mode === "parent-close") await rerender({ open: false });
      else unmount();
      const escape = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true
      });
      const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
      document.dispatchEvent(escape);
      document.dispatchEvent(tab);
      expect(escape.defaultPrevented).toBe(false);
      expect(tab.defaultPrevented).toBe(false);
      await fireEvent.click(target);
      expect(target.checked).toBe(true);
      expect(callbacks.onClose).not.toHaveBeenCalled();
    }
  );

  it("keeps focus on the primary button when Next becomes Finish", async () => {
    const { dialog, controls } = createTour();
    const close = within(dialog.querySelector<HTMLElement>(".onboarding-tour-coach")!).getByRole(
      "button",
      { name: "Close" }
    );
    await waitFor(() => expect(document.activeElement).toBe(close));
    const primary = controls.getByRole("button", { name: "Next" });
    primary.focus();
    for (let step = 1; step < 6; step += 1) await fireEvent.click(primary);
    expect(controls.getByRole("button", { name: "Finish" })).toBe(primary);
    expect(document.activeElement).toBe(primary);
  });
  it("gives concurrently mounted tours distinct title and description IDs", () => {
    const first = createTour();
    const second = createTour();
    for (const attribute of ["aria-labelledby", "aria-describedby"]) {
      const firstId = first.dialog.getAttribute(attribute)!;
      const secondId = second.dialog.getAttribute(attribute)!;
      expect(firstId).not.toBe(secondId);
      expect(first.dialog.querySelector(`[id="${firstId}"]`)).not.toBeNull();
      expect(second.dialog.querySelector(`[id="${secondId}"]`)).not.toBeNull();
    }
  });
  it("preserves the spotlight and cutout while preparing and moving to the next target", async () => {
    vi.stubGlobal("innerWidth", 1440);
    vi.stubGlobal("innerHeight", 900);
    const target = document.createElement("button");
    target.dataset.onboardingTarget = "home";
    document.body.append(target);
    let rect = new DOMRect(40, 60, 180, 44);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      return this === target ? rect : new DOMRect(0, 0, 320, 220);
    });
    const { dialog, controls, callbacks } = createTour(() => target);
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const spotlight = dialog.querySelector<HTMLElement>(".onboarding-tour-spotlight")!;
    const panels = [...dialog.querySelectorAll<HTMLElement>(".onboarding-tour-scrim")];
    let finishPreparation = () => {};
    callbacks.onStepChange.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishPreparation = resolve))
    );
    await fireEvent.click(controls.getByRole("button", { name: "Next" }));
    expect(dialog.querySelector(".onboarding-tour-spotlight")).toBe(spotlight);
    expect(dialog.querySelector(".onboarding-tour-background-fallback")).toBeNull();
    expect(spotlight.style.left).toBe("32px");

    // Drawer mutations or scroll events during preparation must not measure an unfinished target.
    rect = new DOMRect(500, 300, 240, 100);
    const frames: FrameRequestCallback[] = [];
    const requestFrame = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((callback) => {
        frames.push(callback);
        return frames.length;
      });
    await fireEvent.scroll(window);
    frames.forEach((callback) => callback(0));
    expect(spotlight.style.left).toBe("32px");
    requestFrame.mockRestore();
    finishPreparation();

    await waitFor(() => expect(spotlight.style.left).toBe("492px"));
    expect(dialog.querySelector(".onboarding-tour-spotlight")).toBe(spotlight);
    dialog.querySelectorAll(".onboarding-tour-scrim").forEach((panel, index) => {
      expect(panel).toBe(panels[index]);
    });
    expect(spotlight.style.top).toBe("292px");
    expect(spotlight.style.width).toBe("256px");
    expect(spotlight.style.height).toBe("116px");
    expect(panels[0]!.style.height).toBe(spotlight.style.top);
    expect(panels[1]!.style.top).toBe("408px");
    expect(panels[2]!.style.width).toBe(spotlight.style.left);
    expect(panels[2]!.style.height).toBe(spotlight.style.height);
    expect(panels[3]!.style.left).toBe("748px");
    expect(panels[3]!.style.height).toBe(spotlight.style.height);
  });

  it("clears old geometry for missing targets and mounts a fresh spotlight on reopening", async () => {
    const target = document.createElement("button");
    target.dataset.onboardingTarget = "home";
    document.body.append(target);
    let rect = new DOMRect(40, 60, 180, 44);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      return this === target ? rect : new DOMRect(0, 0, 320, 220);
    });
    const { dialog, controls, callbacks, rerender } = createTour((name) =>
      name === "home" ? target : null
    );
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    await fireEvent.click(controls.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).toBeNull());
    expect(dialog.querySelectorAll(".onboarding-tour-scrim")).toHaveLength(0);
    expect(dialog.querySelector(".onboarding-tour-background-fallback")).not.toBeNull();
    await fireEvent.click(controls.getByRole("button", { name: "Previous" }));
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const previousSpotlight = dialog.querySelector(".onboarding-tour-spotlight");
    dialog.close();
    await waitFor(() => expect(callbacks.onClose).toHaveBeenCalledTimes(1));
    expect(dialog.querySelector(".onboarding-tour-spotlight")).toBeNull();
    rect = new DOMRect(200, 140, 44, 44);
    await rerender({ open: false });
    await rerender({ open: true });
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const reopenedSpotlight = dialog.querySelector<HTMLElement>(".onboarding-tour-spotlight")!;
    expect(reopenedSpotlight).not.toBe(previousSpotlight);
    expect(reopenedSpotlight.style.left).toBe("192px");
    expect(reopenedSpotlight.style.top).toBe("132px");
  });

  it.each([390, 1440])("positions beside a real control within a %spx viewport", async (width) => {
    vi.stubGlobal("innerWidth", width);
    vi.stubGlobal("innerHeight", 844);
    const target = document.createElement("button");
    target.dataset.onboardingTarget = "home";
    document.body.append(target);
    const targetRect = new DOMRect(width - 72, 32, 44, 44);
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([
      targetRect
    ] as unknown as DOMRectList);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      return this === target ? targetRect : new DOMRect(0, 0, 320, 220);
    });
    const { dialog } = createTour();
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const spotlight = dialog.querySelector<HTMLElement>(".onboarding-tour-spotlight")!;
    const coach = coachPosition(dialog);
    expect(parseFloat(spotlight.style.left)).toBe(width - 80);
    expect(parseFloat(spotlight.style.top)).toBe(24);
    expect(coach.x).toBeGreaterThanOrEqual(12);
    expect(coach.x + coach.width).toBeLessThanOrEqual(width - 12);
    expect(coach.y + 220).toBeLessThanOrEqual(832);
    // The card never covers the highlighted control.
    expect(coach.y >= 24 + 60 || coach.x + coach.width <= width - 80).toBe(true);
    expect(dialog.querySelectorAll(".onboarding-tour-scrim")).toHaveLength(4);
  });

  it("prepares each real target, supports Previous, and resets on manual reopening", async () => {
    const { controls, callbacks, rerender, dialog } = createTour();
    await waitFor(() => expect(callbacks.onStepChange).toHaveBeenLastCalledWith(0));
    for (let index = 1; index < 6; index += 1) {
      await fireEvent.click(controls.getByRole("button", { name: "Next" }));
      expect(callbacks.onStepChange).toHaveBeenLastCalledWith(index);
    }
    await fireEvent.click(controls.getByRole("button", { name: "Previous" }));
    expect(callbacks.onStepChange).toHaveBeenLastCalledWith(4);
    await fireEvent.click(controls.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(callbacks.onClose).toHaveBeenCalledTimes(1));
    expect(dialog.open).toBe(false);
    await rerender({ open: false });
    await rerender({ open: true });
    await waitFor(() => expect(callbacks.onStepChange).toHaveBeenLastCalledWith(0));
    expect(controls.getByRole("heading").textContent).toBe("home");
  });

  it.each(["close", "native-close", "complete"])(
    "closes through %s without double notification or reopening",
    async (mode) => {
      const { controls, callbacks, dialog } = createTour();
      await waitFor(() => expect(dialog.open).toBe(true));
      if (mode === "complete") {
        for (let index = 1; index < 6; index += 1) {
          await fireEvent.click(controls.getByRole("button", { name: "Next" }));
        }
        await fireEvent.click(controls.getByRole("button", { name: "Finish" }));
      } else if (mode === "native-close") {
        // A programmatic parent cleanup can still close the native dialog.
        dialog.close();
      } else {
        const close = controls.getByRole("button", { name: "Close" });
        await fireEvent.click(close);
        await fireEvent.click(close);
      }
      const expected = mode === "complete" ? callbacks.onComplete : callbacks.onClose;
      await waitFor(() => expect(expected).toHaveBeenCalledTimes(1));
      expect(dialog.open).toBe(false);
      expect(callbacks.onClose).toHaveBeenCalledTimes(mode === "complete" ? 0 : 1);
    }
  );

  it("uses a centred, closable card, never a fabricated highlight, for missing targets", async () => {
    vi.stubGlobal("innerWidth", 1000);
    vi.stubGlobal("innerHeight", 800);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 320, 220)
    );
    const { dialog, controls } = createTour();
    await waitFor(() =>
      expect(dialog.querySelector<HTMLElement>(".onboarding-tour-coach")!.style.transform).not.toBe(
        ""
      )
    );
    expect(dialog.querySelector(".onboarding-tour-spotlight")).toBeNull();
    expect(dialog.querySelector(".onboarding-tour-background-fallback")).not.toBeNull();
    expect(coachPosition(dialog)).toEqual({ x: 340, y: 290, width: 320 });
    expect(controls.getAllByRole("button", { name: "Close" })).toHaveLength(1);
  });

  it("resolves real shell links without adding onboarding attributes to them", async () => {
    vi.stubGlobal("innerWidth", 1440);
    vi.stubGlobal("innerHeight", 900);
    const link = document.createElement("a");
    link.href = "/";
    document.body.append(link);
    const rect = new DOMRect(20, 96, 220, 44);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      return this === link ? rect : new DOMRect(0, 0, 320, 220);
    });
    const resolver = vi.fn(() => link);
    const { dialog, controls } = createTour(resolver);
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    expect(resolver).toHaveBeenCalledWith("home");
    expect(dialog.querySelector<HTMLElement>(".onboarding-tour-spotlight")!.style.top).toBe("88px");
    await fireEvent.click(controls.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(resolver).toHaveBeenCalledWith("navigation"));
    expect(link.hasAttribute("data-onboarding-target")).toBe(false);
    link.remove();
  });

  it("highlights the visible union of a grouped target", async () => {
    vi.stubGlobal("innerWidth", 600);
    vi.stubGlobal("innerHeight", 400);
    const first = document.createElement("li");
    const second = document.createElement("li");
    document.body.append(first, second);
    const firstRect = new DOMRect(40, 60, 180, 44);
    const secondRect = new DOMRect(40, 160, 220, 44);
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(function (
      this: HTMLElement
    ) {
      return (this === first
        ? [firstRect]
        : this === second
          ? [secondRect]
          : [new DOMRect(0, 0, 320, 220)]) as unknown as DOMRectList;
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      return this === first
        ? firstRect
        : this === second
          ? secondRect
          : new DOMRect(0, 0, 320, 220);
    });

    const { dialog } = createTour(() => [first, second]);
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const spotlight = dialog.querySelector<HTMLElement>(".onboarding-tour-spotlight")!;
    expect(spotlight.style.left).toBe("32px");
    expect(spotlight.style.top).toBe("52px");
    expect(spotlight.style.width).toBe("236px");
    expect(spotlight.style.height).toBe("160px");
    first.remove();
    second.remove();
  });

  it("clips grouped targets to their visible scroll container", async () => {
    vi.stubGlobal("innerWidth", 600);
    vi.stubGlobal("innerHeight", 400);
    const scroller = document.createElement("div");
    const target = document.createElement("li");
    scroller.style.overflowY = "hidden";
    scroller.append(target);
    document.body.append(scroller);
    const scrollerRect = new DOMRect(20, 80, 260, 120);
    const targetRect = new DOMRect(0, 60, 180, 80);
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([
      targetRect
    ] as unknown as DOMRectList);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      return this === scroller
        ? scrollerRect
        : this === target
          ? targetRect
          : new DOMRect(0, 0, 320, 220);
    });
    const originalGetComputedStyle = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudoElement) => {
      const style = originalGetComputedStyle(element, pseudoElement);
      if (element === scroller) {
        Object.defineProperty(style, "overflowY", { configurable: true, value: "hidden" });
      }
      return style;
    });
    const { dialog } = createTour(() => target);
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const spotlight = dialog.querySelector<HTMLElement>(".onboarding-tour-spotlight")!;
    expect(spotlight.style.left).toBe("4px");
    expect(spotlight.style.top).toBe("72px");
    expect(spotlight.style.width).toBe("184px");
    expect(spotlight.style.height).toBe("76px");
    scroller.remove();
  });

  it("restores focus without scrolling away from the restored page position", async () => {
    const trigger = document.createElement("button");
    document.body.append(trigger);
    trigger.focus();
    const focus = vi.spyOn(trigger, "focus");
    vi.spyOn(trigger, "getClientRects").mockReturnValue([
      new DOMRect(0, 0, 44, 44)
    ] as unknown as DOMRectList);
    const { dialog, callbacks } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    dialog.close();
    await waitFor(() => expect(callbacks.onClose).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(focus).toHaveBeenCalledWith({ preventScroll: true }));
    trigger.remove();
  });

  it("cycles Tab within the visible coach controls in DOM order", async () => {
    const { dialog, controls } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    const coach = dialog.querySelector<HTMLElement>(".onboarding-tour-coach")!;
    const close = within(coach).getByRole("button", { name: "Close" });
    const next = within(coach).getByRole("button", { name: "Next" });
    const disabled = document.createElement("button");
    disabled.textContent = "Disabled";
    disabled.disabled = true;
    const hidden = document.createElement("button");
    hidden.textContent = "Hidden";
    hidden.hidden = true;
    close.after(disabled, hidden);

    next.focus();
    const forward = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    document.dispatchEvent(forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(close);

    close.focus();
    const backward = new KeyboardEvent("keydown", {
      key: "Tab",
      shiftKey: true,
      bubbles: true,
      cancelable: true
    });
    document.dispatchEvent(backward);
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(next);

    close.focus();
    const skipsDisabled = new KeyboardEvent("keydown", {
      key: "Tab",
      bubbles: true,
      cancelable: true
    });
    document.dispatchEvent(skipsDisabled);
    expect(document.activeElement).toBe(next);
    expect(document.activeElement).not.toBe(disabled);
    expect(document.activeElement).not.toBe(hidden);
    expect(controls.getByRole("button", { name: "Next" })).toBe(next);
  });

  it.each([
    [false, "Close"],
    [true, "Next"]
  ])("recaptures focus from outside the coach with shiftKey=%s", async (shiftKey, expected) => {
    const { dialog } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    const coach = dialog.querySelector<HTMLElement>(".onboarding-tour-coach")!;
    document.body.tabIndex = -1;
    document.body.focus();
    expect(document.activeElement).toBe(document.body);

    const event = new KeyboardEvent("keydown", {
      key: "Tab",
      shiftKey,
      bubbles: true,
      cancelable: true
    });
    document.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(within(coach).getByRole("button", { name: expected }));
    document.body.removeAttribute("tabindex");
  });

  it("removes the document Tab handler when the tour closes", async () => {
    const { dialog, callbacks } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    dialog.close();
    await waitFor(() => expect(callbacks.onClose).toHaveBeenCalledTimes(1));

    const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    document.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });
});

const stubMotion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query === "(prefers-reduced-motion: reduce)",
    media: query
  }));

const pressKey = (key: string) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  document.dispatchEvent(event);
  flushSync();
  return event;
};

describe("tour flow controls", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("dir");
  });

  it("offers Skip before the last step and dismisses through it", async () => {
    const { dialog, controls, callbacks } = createTour(undefined, { skipLabel: "Skip guide" });
    await waitFor(() => expect(dialog.open).toBe(true));
    for (let index = 1; index < 6; index += 1) {
      expect(controls.getByRole("button", { name: "Skip guide" })).toBeTruthy();
      await fireEvent.click(controls.getByRole("button", { name: "Next" }));
    }
    expect(controls.queryByRole("button", { name: "Skip guide" })).toBeNull();
    await fireEvent.click(controls.getByRole("button", { name: "Previous" }));
    await fireEvent.click(controls.getByRole("button", { name: "Skip guide" }));
    await waitFor(() => expect(callbacks.onClose).toHaveBeenCalledTimes(1));
    expect(callbacks.onComplete).not.toHaveBeenCalled();
    expect(dialog.open).toBe(false);
  });

  it("moves with the arrow keys and never past either end", async () => {
    const { dialog, controls, callbacks } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    expect(pressKey("ArrowLeft").defaultPrevented).toBe(true);
    expect(controls.getByRole("heading").textContent).toBe("home");
    pressKey("ArrowRight");
    pressKey("ArrowRight");
    expect(controls.getByRole("heading").textContent).toBe("settings");
    pressKey("ArrowLeft");
    expect(controls.getByRole("heading").textContent).toBe("navigation");
    for (let index = 0; index < 8; index += 1) pressKey("ArrowRight");
    expect(controls.getByRole("heading").textContent).toBe("language");
    expect(callbacks.onComplete).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
  });

  it("swaps the arrow keys in a right-to-left document", async () => {
    document.documentElement.setAttribute("dir", "rtl");
    const { dialog, controls } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    pressKey("ArrowLeft");
    expect(controls.getByRole("heading").textContent).toBe("navigation");
    pressKey("ArrowRight");
    expect(controls.getByRole("heading").textContent).toBe("home");
  });

  it("names the progress with the step numbers and keeps the dots decorative", async () => {
    const { dialog, controls } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    expect(controls.getByText("Step 1 of 6")).toBeTruthy();
    const dots = dialog.querySelectorAll(".onboarding-tour-dot");
    expect(dots).toHaveLength(6);
    expect(dots[0]!.parentElement!.getAttribute("aria-hidden")).toBe("true");
    await fireEvent.click(controls.getByRole("button", { name: "Next" }));
    expect(controls.getByText("Step 2 of 6")).toBeTruthy();
  });

  it("marks the current dot by shape as well as colour", async () => {
    const { dialog, controls } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    const widths = () =>
      [...dialog.querySelectorAll(".onboarding-tour-dot")].map((dot) =>
        dot.classList.contains("w-4") ? "pill" : "dot"
      );
    expect(widths()).toEqual(["pill", "dot", "dot", "dot", "dot", "dot"]);
    await fireEvent.click(controls.getByRole("button", { name: "Next" }));
    expect(widths()).toEqual(["dot", "pill", "dot", "dot", "dot", "dot"]);
  });

  it("ends on a centred summary whose link completes the tour", async () => {
    const steps: TourStep[] = [
      { icon: "mdi:menu", title: "First", description: "One", target: "home" },
      {
        icon: "mdi:check",
        title: "Done here",
        description: "All set",
        link: { label: "Go home", href: "/" }
      }
    ];
    const { dialog, controls, callbacks, target } = (() => {
      const measured = createMeasuredTourTarget();
      return { ...createTour(() => measured, { steps }), target: measured };
    })();
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    expect(controls.queryByRole("link", { name: "Go home" })).toBeNull();
    await fireEvent.click(controls.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).toBeNull());
    expect(dialog.querySelector(".onboarding-tour-background-fallback")).not.toBeNull();
    const link = controls.getByRole("link", { name: "Go home" });
    expect(link.getAttribute("href")).toBe("/");
    link.addEventListener("click", (event) => event.preventDefault());
    await fireEvent.click(link);
    await waitFor(() => expect(callbacks.onComplete).toHaveBeenCalledTimes(1));
    expect(callbacks.onClose).not.toHaveBeenCalled();
    expect(target.isConnected).toBe(true);
  });

  it("splits distant targets into separate cutouts and keeps the scrim between them", async () => {
    vi.stubGlobal("innerWidth", 390);
    vi.stubGlobal("innerHeight", 800);
    const top = document.createElement("button");
    const bottom = document.createElement("nav");
    document.body.append(top, bottom);
    const rects = new Map<Element, DOMRect>([
      [top, new DOMRect(20, 20, 44, 44)],
      [bottom, new DOMRect(40, 720, 330, 68)]
    ]);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      return rects.get(this) ?? new DOMRect(0, 0, 320, 220);
    });
    const { dialog } = createTour(() => [top, bottom]);
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const rings = dialog.querySelectorAll<HTMLElement>(".onboarding-tour-spotlight");
    expect(rings).toHaveLength(2);
    expect(rings[1]!.getAttribute("aria-hidden")).toBe("true");
    expect(rings[1]!.style.top).toBe("712px");
    const panels = [...dialog.querySelectorAll<HTMLElement>(".onboarding-tour-scrim")];
    // A full-width band covers the page between the two cutouts.
    expect(
      panels.some(
        (panel) =>
          panel.style.left === "0px" && panel.style.top === "72px" && panel.style.width === "390px"
      )
    ).toBe(true);
    top.remove();
    bottom.remove();
  });

  it("places the card on the inline-end side when the inline-start side has no room", async () => {
    vi.stubGlobal("innerWidth", 1440);
    vi.stubGlobal("innerHeight", 900);
    const rail = document.createElement("nav");
    document.body.append(rail);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      return this === rail ? new DOMRect(0, 0, 272, 900) : new DOMRect(0, 0, 320, 220);
    });
    const { dialog } = createTour(() => rail);
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    const coach = coachPosition(dialog);
    expect(coach.x).toBe(280 + 16);
    expect(coach.y).toBe(12);
    rail.remove();
  });

  it("anchors a narrow-screen card above the bottom bar unless that covers the target", async () => {
    vi.stubGlobal("innerWidth", 390);
    vi.stubGlobal("innerHeight", 800);
    const control = document.createElement("button");
    document.body.append(control);
    let controlRect = new DOMRect(300, 16, 44, 44);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      return this === control ? controlRect : new DOMRect(0, 0, 320, 220);
    });
    // The caller reports the bar covering the bottom 80px.
    const { dialog, controls } = createTour(() => control, { bottomReserve: () => 80 });
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    // Above the bar with a 12px gap: 720 - 12 - 220.
    expect(coachPosition(dialog)).toEqual({ x: 35, y: 488, width: 320 });

    controlRect = new DOMRect(20, 560, 200, 44);
    await fireEvent.click(controls.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(coachPosition(dialog).y).toBe(12));
    control.remove();
  });
});

describe("tour motion and focus restoration", () => {
  it("fades out before closing and restores focus to the fallback afterwards", async () => {
    stubMotion(false);
    const fallback = document.createElement("button");
    document.body.append(fallback);
    vi.spyOn(fallback, "getClientRects").mockReturnValue([
      new DOMRect(0, 0, 44, 44)
    ] as unknown as DOMRectList);
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const { dialog, controls, callbacks } = createTour(undefined, {
      fallbackFocus: () => fallback
    });
    await waitFor(() => expect(dialog.open).toBe(true));
    // The opener disappears while the tour is open, as a settings menu item does.
    opener.remove();

    await fireEvent.click(controls.getByRole("button", { name: "Close" }));
    expect(dialog.hasAttribute("data-closing")).toBe(true);
    expect(dialog.open).toBe(true);
    expect(callbacks.onClose).not.toHaveBeenCalled();

    await waitFor(() => expect(dialog.open).toBe(false));
    await waitFor(() => expect(callbacks.onClose).toHaveBeenCalledTimes(1));
    expect(dialog.hasAttribute("data-closing")).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(fallback));
    fallback.remove();
  });

  it("closes immediately without a fade under reduced motion", async () => {
    stubMotion(true);
    const { dialog, controls, callbacks } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    await fireEvent.click(controls.getByRole("button", { name: "Close" }));
    expect(dialog.open).toBe(false);
    expect(dialog.hasAttribute("data-closing")).toBe(false);
    await waitFor(() => expect(callbacks.onClose).toHaveBeenCalledTimes(1));
  });

  it("closes immediately under the site low-motion setting", async () => {
    stubMotion(false);
    document.documentElement.setAttribute("data-low-motion", "");
    const { dialog, controls } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    await fireEvent.click(controls.getByRole("button", { name: "Close" }));
    expect(dialog.open).toBe(false);
    document.documentElement.removeAttribute("data-low-motion");
  });

  it("does not move focus to the fallback when the parent closes the tour", async () => {
    const fallbackFocus = vi.fn(() => null);
    const { dialog, rerender } = createTour(undefined, { fallbackFocus });
    await waitFor(() => expect(dialog.open).toBe(true));
    await rerender({ open: false });
    await waitFor(() => expect(dialog.open).toBe(false));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fallbackFocus).not.toHaveBeenCalled();
  });

  it("still reports a user close once when the parent closes the tour during the fade", async () => {
    stubMotion(false);
    const { dialog, controls, callbacks, rerender } = createTour();
    await waitFor(() => expect(dialog.open).toBe(true));
    await fireEvent.click(controls.getByRole("button", { name: "Close" }));
    expect(dialog.hasAttribute("data-closing")).toBe(true);
    await rerender({ open: false });
    await waitFor(() => expect(dialog.open).toBe(false));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(callbacks.onClose).toHaveBeenCalledTimes(1);
    expect(callbacks.onComplete).not.toHaveBeenCalled();
  });

  it("does not return focus to an opener inside an inert region", async () => {
    stubMotion(true);
    const fallback = document.createElement("button");
    const region = document.createElement("div");
    const opener = document.createElement("button");
    region.append(opener);
    document.body.append(fallback, region);
    for (const element of [fallback, opener]) {
      vi.spyOn(element, "getClientRects").mockReturnValue([
        new DOMRect(0, 0, 44, 44)
      ] as unknown as DOMRectList);
    }
    opener.focus();
    const { dialog, controls } = createTour(undefined, { fallbackFocus: () => fallback });
    await waitFor(() => expect(dialog.open).toBe(true));
    region.inert = true;
    region.setAttribute("inert", "");
    await fireEvent.click(controls.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(document.activeElement).toBe(fallback));
    fallback.remove();
    region.remove();
  });
});

describe("tour step preparation", () => {
  it("measures the step and keeps working when its preparation rejects", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const target = createMeasuredTourTarget();
    const onStepChange = vi.fn(() => Promise.reject(new Error("menu failed")));
    const { dialog, controls } = createTour(() => target, { onStepChange });
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: "menu failed" }));
    const spotlight = dialog.querySelector<HTMLButtonElement>(".onboarding-tour-spotlight")!;
    expect(spotlight.disabled).toBe(false);
    await fireEvent.click(controls.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(controls.getByRole("heading").textContent).toBe("navigation"));
    expect(onStepChange).toHaveBeenLastCalledWith(1);
    await waitFor(() =>
      expect(dialog.querySelector<HTMLButtonElement>(".onboarding-tour-spotlight")!.disabled).toBe(
        false
      )
    );
  });

  it("keeps the highlight usable while a resize re-measures the same step", async () => {
    const { dialog, callbacks } = createMeasuredTour();
    await waitFor(() => expect(dialog.querySelector(".onboarding-tour-spotlight")).not.toBeNull());
    await waitFor(() =>
      expect(dialog.querySelector<HTMLButtonElement>(".onboarding-tour-spotlight")!.disabled).toBe(
        false
      )
    );
    const calls = callbacks.onStepChange.mock.calls.length;
    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("resize"));
    flushSync();
    expect(dialog.querySelector<HTMLButtonElement>(".onboarding-tour-spotlight")!.disabled).toBe(
      false
    );
    // Several resize events in one frame prepare the step once.
    await waitFor(() => expect(callbacks.onStepChange).toHaveBeenCalledTimes(calls + 1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(callbacks.onStepChange).toHaveBeenCalledTimes(calls + 1);
    expect(callbacks.onStepChange).toHaveBeenLastCalledWith(0);
  });
});
