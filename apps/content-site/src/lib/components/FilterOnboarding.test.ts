import { cleanup, fireEvent, render, waitFor, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BeforeNavigate } from "$app/navigation";
import { tick } from "svelte";
import FilterOnboarding from "./FilterOnboarding.svelte";

type NavigationDetails = Pick<BeforeNavigate, "shallow" | "type">;
const navigationCallbacks = vi.hoisted(() => [] as ((navigation: NavigationDetails) => void)[]);

vi.mock("$app/navigation", () => ({
  beforeNavigate: (callback: (navigation: NavigationDetails) => void) =>
    navigationCallbacks.push(callback)
}));

const triggerBeforeNavigate = (navigation: NavigationDetails): void => {
  navigationCallbacks.forEach((callback) => callback(navigation));
};

const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");

beforeEach(() => {
  navigationCallbacks.length = 0;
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
  document.querySelectorAll("dialog[data-test-filter]").forEach((dialog) => dialog.remove());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalShowModal)
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", originalShowModal);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  if (originalClose) Object.defineProperty(HTMLDialogElement.prototype, "close", originalClose);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

const labels: Record<string, string> = {
  "onboarding.nextLabel": "Next",
  "onboarding.previousLabel": "Previous",
  "onboarding.finishLabel": "Finish",
  "shared.action.close": "Close"
};

const setup = () => {
  const filter = document.createElement("dialog");
  filter.dataset.testFilter = "";
  const name = document.createElement("input");
  name.dataset.filterGuide = "name";
  name.scrollIntoView = vi.fn();
  const actions = document.createElement("button");
  actions.dataset.filterGuide = "actions";
  actions.scrollIntoView = vi.fn();
  const panel = document.createElement("div");
  panel.className = "modal-box";
  panel.append(name, actions);
  filter.append(panel);
  document.body.append(filter);
  const result = render(FilterOnboarding, {
    dialog: filter,
    translate: (key: string) => labels[key] ?? key,
    targets: ["name", "actions"]
  });
  const tour = result.container.querySelector<HTMLDialogElement>("dialog.onboarding-tour")!;
  // Stands in for the guide button inside the open filter dialog.
  const startGuide = async () => {
    filter.showModal();
    result.component.start();
    await tick();
  };
  return { ...result, filter, panel, tour, name, actions, startGuide };
};

describe("filter guide", () => {
  it("renders no prompt of its own and never opens without the guide button", async () => {
    const { container, tour, filter } = setup();
    expect(container.querySelectorAll("dialog")).toHaveLength(1);
    filter.showModal();
    await tick();
    expect(tour.open).toBe(false);
    expect(window.localStorage.length).toBe(0);
  });

  it("reports whether any guide target is rendered", () => {
    const { component, name, actions } = setup();
    expect(component.available()).toBe(true);
    name.remove();
    actions.remove();
    expect(component.available()).toBe(false);
  });

  it("does nothing while the filter dialog is closed", async () => {
    const { component, tour } = setup();
    component.start();
    await tick();
    expect(tour.open).toBe(false);
  });

  it("starts at the first control, scrolls each step and leaves filters open", async () => {
    const { tour, filter, name, actions, startGuide } = setup();
    await startGuide();
    await waitFor(() => expect(tour.open).toBe(true));
    expect(name.scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "instant" });
    await fireEvent.click(within(tour).getByRole("button", { name: "Next" }));
    expect(actions.scrollIntoView).toHaveBeenCalledOnce();
    await fireEvent.click(within(tour).getByRole("button", { name: "Finish" }));
    await waitFor(() => expect(tour.open).toBe(false));
    expect(filter.open).toBe(true);
  });

  it("can be replayed after it ends", async () => {
    const { component, tour, startGuide } = setup();
    await startGuide();
    await waitFor(() => expect(tour.open).toBe(true));
    await fireEvent.click(within(tour).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(tour.open).toBe(false));
    component.start();
    await waitFor(() => expect(tour.open).toBe(true));
  });

  it("snapshots a rendered conditional control without shifting indices on later prop updates", async () => {
    const { panel, tour, startGuide, rerender, actions } = setup();
    const supportUnit = document.createElement("fieldset");
    supportUnit.dataset.filterGuide = "supportUnit";
    supportUnit.scrollIntoView = vi.fn();
    panel.insertBefore(supportUnit, actions);
    await rerender({ targets: ["name", "supportUnit", "actions"] });
    await startGuide();
    await waitFor(() => expect(tour.open).toBe(true));
    await rerender({ targets: ["name", "actions"] });
    await fireEvent.click(within(tour).getByRole("button", { name: "Next" }));
    expect(supportUnit.scrollIntoView).toHaveBeenCalledOnce();
    expect(within(tour).getByRole("heading").textContent).toBe(
      "filterGuide.steps.supportUnit.title"
    );
    await fireEvent.click(within(tour).getByRole("button", { name: "Next" }));
    expect(actions.scrollIntoView).toHaveBeenCalledOnce();
    expect(within(tour).getByRole("button", { name: "Finish" })).toBeTruthy();
  });

  it("excludes an unavailable conditional target instead of counting a fallback step", async () => {
    const { tour, startGuide, rerender, actions } = setup();
    await rerender({ targets: ["name", "supportUnit", "actions"] });
    await startGuide();
    await waitFor(() => expect(tour.open).toBe(true));
    await fireEvent.click(within(tour).getByRole("button", { name: "Next" }));
    expect(actions.scrollIntoView).toHaveBeenCalledOnce();
    expect(within(tour).getByRole("heading").textContent).toBe("filterGuide.steps.actions.title");
    expect(within(tour).getByRole("button", { name: "Finish" })).toBeTruthy();
  });

  it("leaves filters usable without starting an empty tour", async () => {
    const { tour, filter, name, actions, startGuide } = setup();
    name.remove();
    actions.remove();
    await startGuide();
    expect(filter.open).toBe(true);
    expect(tour.open).toBe(false);
  });

  it("stops rather than presenting a fallback if a snapshotted control disappears", async () => {
    const { tour, filter, actions, startGuide } = setup();
    await startGuide();
    await waitFor(() => expect(tour.open).toBe(true));
    actions.remove();
    await fireEvent.click(within(tour).getByRole("button", { name: "Next" }));
    await waitFor(() => expect(tour.open).toBe(false));
    expect(filter.open).toBe(true);
  });

  it("stops an active tour when its underlying filter closes", async () => {
    const { tour, filter, startGuide } = setup();
    await startGuide();
    await waitFor(() => expect(tour.open).toBe(true));
    filter.close();
    await waitFor(() => expect(tour.open).toBe(false));
  });

  it("closes both guide and filter on navigation during the tour", async () => {
    const { tour, filter, startGuide } = setup();
    await startGuide();
    await waitFor(() => expect(tour.open).toBe(true));
    triggerBeforeNavigate({ shallow: false, type: "goto" });
    await waitFor(() => expect(tour.open).toBe(false));
    expect(filter.open).toBe(false);
  });

  it("leaves an open filter dialog alone on navigation when no tour runs", () => {
    const { filter } = setup();
    filter.showModal();
    triggerBeforeNavigate({ shallow: false, type: "goto" });
    expect(filter.open).toBe(true);
  });

  it("keeps the guide and filter open during a shallow goto navigation", async () => {
    const { tour, filter, startGuide } = setup();
    await startGuide();
    await waitFor(() => expect(tour.open).toBe(true));

    triggerBeforeNavigate({ shallow: true, type: "goto" });

    expect(tour.open).toBe(true);
    expect(filter.open).toBe(true);
  });

  it("keeps the guide dismissible when a target is missing", async () => {
    const { tour, filter, name, startGuide } = setup();
    // Present when the guide starts, gone before its first step is measured.
    await startGuide();
    name.remove();
    await waitFor(() => expect(tour.open).toBe(true));
    await fireEvent.click(
      within(tour.querySelector<HTMLElement>(".onboarding-tour-coach")!).getByRole("button", {
        name: "Close"
      })
    );
    await waitFor(() => expect(tour.open).toBe(false));
    expect(filter.open).toBe(true);
  });

  it("closes a tour from its close control, with no Skip action, leaving its filter dialog usable", async () => {
    const { tour, filter, startGuide } = setup();
    await startGuide();
    await waitFor(() => expect(tour.open).toBe(true));
    expect(within(tour).queryByRole("button", { name: "Skip guide" })).toBeNull();
    await fireEvent.click(within(tour).getByRole("button", { name: "Close" }));
    expect(tour.open).toBe(false);
    expect(filter.open).toBe(true);
  });

  it("fades the guide out on Escape and keeps its filter dialog open", async () => {
    // Motion allowed: the guide fades for 150ms before it closes.
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query }));
    const { tour, filter, startGuide } = setup();
    // Stands in for the native Escape handling of a modal filter dialog.
    const filterEscape = vi.fn((event: KeyboardEvent) => {
      if (event.key === "Escape") filter.close();
    });
    filter.addEventListener("keydown", filterEscape);
    await startGuide();
    await waitFor(() => expect(tour.open).toBe(true));

    filter.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
    );
    await tick();
    expect(tour.hasAttribute("data-closing")).toBe(true);
    expect(tour.open).toBe(true);
    expect(filterEscape).not.toHaveBeenCalled();

    await waitFor(() => expect(tour.open).toBe(false));
    expect(tour.hasAttribute("data-closing")).toBe(false);
    expect(filter.open).toBe(true);
    // finishTour already ran: a later navigation finds no tour to end and leaves the filter.
    triggerBeforeNavigate({ shallow: false, type: "goto" });
    expect(filter.open).toBe(true);
  });
});
