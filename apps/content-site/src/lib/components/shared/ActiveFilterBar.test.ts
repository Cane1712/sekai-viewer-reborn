import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import "#lib/icons/mdi.js";
import ActiveFilterBar from "./ActiveFilterBar.svelte";
import type { ActiveFilterChip } from "./active-filter-bar";

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

const chips: ActiveFilterChip[] = [
  { key: "name:miku", group: "name", value: "miku", label: "Name: miku" },
  {
    key: "unit:piapro",
    group: "unit",
    value: "piapro",
    label: "Virtual Singer",
    icon: { kind: "unit", unit: "piapro" }
  },
  {
    key: "character:21",
    group: "character",
    value: "21",
    label: "Miku",
    icon: { kind: "character", characterId: "21" }
  },
  {
    key: "attr:cute",
    group: "attr",
    value: "cute",
    label: "Cute",
    icon: { kind: "image", src: "/cute.png" }
  },
  {
    key: "unit:mixed",
    group: "unit",
    value: "mixed",
    label: "Mixed",
    icon: { kind: "icon", icon: "mdi:puzzle" }
  }
];

const renderBar = (props: {
  countLabel?: string | null;
  countPending?: boolean;
  disabled?: boolean;
  chips?: ActiveFilterChip[];
  onRemove?: (chip: ActiveFilterChip) => void;
  onClearAll?: () => void;
}) => {
  const filterButton = document.createElement("button");
  filterButton.id = "filters";
  document.body.append(filterButton);
  return render(ActiveFilterBar, {
    countLabel: props.countLabel ?? null,
    countPending: props.countPending ?? false,
    disabled: props.disabled ?? false,
    chips: props.chips ?? [],
    listLabel: "Filters",
    removeLabel: (label: string) => `Remove filter: ${label}`,
    clearAllLabel: "Clear all",
    filterButtonId: "filters",
    onRemove: props.onRemove ?? (() => {}),
    onClearAll: props.onClearAll ?? (() => {})
  });
};

describe("ActiveFilterBar", () => {
  it("renders nothing without a count or chips", () => {
    const { container } = renderBar({});
    expect(container.innerHTML.replaceAll("<!---->", "").trim()).toBe("");
  });

  it("holds the count's place with a placeholder while it loads", () => {
    const { container } = renderBar({ countPending: true });
    const row = container.querySelector("div");
    expect(row?.className).toContain("min-h-11");
    expect(row?.querySelector(".skeleton")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("names the chip list", () => {
    renderBar({ chips: chips.slice(0, 2) });
    expect(screen.getByRole("list", { name: "Filters" })).toBeTruthy();
  });

  it("shows chips and Clear all as disabled while the list loads, and ignores them", async () => {
    const onRemove = vi.fn();
    const onClearAll = vi.fn();
    renderBar({ chips: chips.slice(0, 2), disabled: true, onRemove, onClearAll });

    const chip = screen.getByRole("button", { name: "Remove filter: Name: miku" });
    const clear = screen.getByRole("button", { name: "Clear all" });
    expect(chip.getAttribute("aria-disabled")).toBe("true");
    expect(chip.className).toContain("cursor-not-allowed");
    expect(clear.getAttribute("aria-disabled")).toBe("true");
    await fireEvent.click(chip);
    await fireEvent.click(clear);
    expect(onRemove).not.toHaveBeenCalled();
    expect(onClearAll).not.toHaveBeenCalled();
  });

  it("moves focus past chips that went with the removed one", async () => {
    const onRemove = vi.fn();
    const { rerender } = renderBar({ chips: chips.slice(1, 4), onRemove });
    onRemove.mockImplementation(() => {
      void rerender({ chips: chips.slice(3, 4) });
    });

    await fireEvent.click(screen.getByRole("button", { name: "Remove filter: Virtual Singer" }));

    await vi.waitFor(() =>
      expect(document.activeElement?.getAttribute("aria-label")).toBe("Remove filter: Cute")
    );
  });

  it("shows only the count when no filter is applied", () => {
    renderBar({ countLabel: "27 songs" });
    const count = screen.getByText("27 songs");
    expect(count.className).toContain("tabular-nums");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("names every chip as a remove action and shows its icon", () => {
    const { container } = renderBar({ countLabel: "3 cards", chips });

    expect(
      screen.getAllByRole("button", { name: /^Remove filter: / }).map((b) => b.ariaLabel)
    ).toEqual([
      "Remove filter: Name: miku",
      "Remove filter: Virtual Singer",
      "Remove filter: Miku",
      "Remove filter: Cute",
      "Remove filter: Mixed"
    ]);
    for (const button of screen.getAllByRole("button", { name: /^Remove filter: / })) {
      expect(button.className).toContain("min-h-11");
      expect(button.className).toContain("rounded-full");
    }
    expect(container.querySelector('img[src="/cute.png"]')).toBeTruthy();
    expect(screen.getByRole("button", { name: "Clear all" })).toBeTruthy();
  });

  it("offers Clear all only from two chips", () => {
    renderBar({ chips: chips.slice(0, 1) });
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
  });

  it("moves focus to the next chip after a removal", async () => {
    const onRemove = vi.fn();
    const { rerender } = renderBar({ chips: chips.slice(0, 3), onRemove });

    const first = screen.getByRole("button", { name: "Remove filter: Name: miku" });
    first.focus();
    // The page drops the chip synchronously, as its remove handler does.
    onRemove.mockImplementation(() => {
      void rerender({ chips: chips.slice(1, 3) });
    });
    await fireEvent.click(first);

    expect(onRemove).toHaveBeenCalledWith(chips[0]);
    await vi.waitFor(() =>
      expect(document.activeElement?.getAttribute("aria-label")).toBe(
        "Remove filter: Virtual Singer"
      )
    );
  });

  it("moves focus to the filter button after the last chip goes", async () => {
    const onRemove = vi.fn();
    const { rerender } = renderBar({ chips: chips.slice(0, 1), onRemove });
    onRemove.mockImplementation(() => {
      void rerender({ chips: [] });
    });

    await fireEvent.click(screen.getByRole("button", { name: "Remove filter: Name: miku" }));

    await vi.waitFor(() => expect(document.activeElement?.id).toBe("filters"));
  });

  it("keeps focus on a chip the page did not remove", async () => {
    renderBar({ chips: chips.slice(0, 2) });
    const chip = screen.getByRole("button", { name: "Remove filter: Name: miku" });
    chip.focus();

    await fireEvent.click(chip);

    expect(document.activeElement).toBe(chip);
  });

  it("clears every filter and returns focus to the filter button", async () => {
    const onClearAll = vi.fn();
    const { rerender } = renderBar({ chips: chips.slice(0, 2), onClearAll });
    onClearAll.mockImplementation(() => {
      void rerender({ chips: [] });
    });

    await fireEvent.click(screen.getByRole("button", { name: "Clear all" }));

    expect(onClearAll).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe("filters"));
  });
});
