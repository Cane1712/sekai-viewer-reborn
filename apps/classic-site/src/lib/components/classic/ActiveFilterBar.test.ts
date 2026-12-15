import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import ActiveFilterBar from "./ActiveFilterBar.svelte";
import StatusChip from "./StatusChip.svelte";

afterEach(() => cleanup());

const props = (chips: { key: string; label: string; onremove: () => void }[]) => ({
  chips,
  listLabel: "Active filters",
  removeLabel: (label: string) => `Remove filter: ${label}`,
  clearAllLabel: "Clear all",
  onclearall: vi.fn()
});

describe("ActiveFilterBar", () => {
  it("renders nothing without an active filter", () => {
    render(ActiveFilterBar, props([]));
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("removes one chip or clears all", async () => {
    const onremove = vi.fn();
    const all = props([
      { key: "a", label: "Rare", onremove },
      { key: "b", label: "Cute", onremove: vi.fn() }
    ]);
    render(ActiveFilterBar, all);

    const list = screen.getByRole("list", { name: "Active filters" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    await fireEvent.click(screen.getByRole("button", { name: "Remove filter: Rare" }));
    expect(onremove).toHaveBeenCalledOnce();
    await fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(all.onclearall).toHaveBeenCalledOnce();
  });
});

describe("StatusChip", () => {
  const labels = { upcoming: "Upcoming", ongoing: "Ongoing", ended: "Ended" };
  const hour = 3_600_000;

  it("names the status after hydration", () => {
    const now = Date.now();
    render(StatusChip, { startAt: now - hour, endAt: now + hour, labels });
    expect(screen.getByText("Ongoing")).toBeTruthy();
    cleanup();
    render(StatusChip, { startAt: now + hour, endAt: now + 2 * hour, labels });
    expect(screen.getByText("Upcoming")).toBeTruthy();
    cleanup();
    render(StatusChip, { startAt: now - 2 * hour, endAt: now - hour, labels });
    expect(screen.getByText("Ended")).toBeTruthy();
  });
});
