import { render, screen, within } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { expect, it, vi } from "vitest";
import SegmentedControl from "./segmented-control.svelte";
import SettingsRow from "./settings-row.svelte";
import { MOBILE_SETTINGS_PANEL_CLASS, SETTINGS_ROWS_CLASS } from "./settings-panel";

const regionOptions = ["JP", "EN", "TW"].map((label) => ({ value: label.toLowerCase(), label }));

it("labels a segmented control by its row label and reports a choice", () => {
  const onchange = vi.fn();
  render(SettingsRow, {
    label: "Game region",
    "data-onboarding-target": "region",
    control: createRawSnippet((labelId: () => string) => ({
      render: () => `<div role="group" aria-labelledby="${labelId()}"></div>`
    }))
  });
  const group = screen.getByRole("group", { name: "Game region" });
  expect(group.closest("[data-onboarding-target='region']")).not.toBeNull();
  expect(screen.getByText("Game region").title).toBe("Game region");

  const { container } = render(SegmentedControl, {
    options: regionOptions,
    value: "en",
    label: "Region",
    onchange
  });
  const segments = within(container).getAllByRole("button");
  expect(segments.map((segment) => segment.getAttribute("aria-pressed"))).toEqual([
    "false",
    "true",
    "false"
  ]);
  expect(segments[1]!.className).toContain("btn-primary");
  segments[2]!.click();
  expect(onchange).toHaveBeenCalledWith("tw");
});

it("renders link segments with the current page marked", () => {
  render(SegmentedControl, {
    options: regionOptions.map((option) => ({ ...option, href: `/tracker/${option.value}` })),
    value: "tw",
    label: "Region"
  });
  const links = within(screen.getByRole("group", { name: "Region" })).getAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/tracker/jp",
    "/tracker/en",
    "/tracker/tw"
  ]);
  expect(links.map((link) => link.getAttribute("aria-current"))).toEqual([null, null, "page"]);
});

it("keeps icon-only segments named and titled", () => {
  render(SegmentedControl, {
    options: [{ value: "dark", label: "Dark", icon: "mdi:weather-night" }],
    value: "dark",
    label: "Appearance",
    iconOnly: true
  });
  const segment = screen.getByRole("button", { name: "Dark" });
  expect(segment.title).toBe("Dark");
  expect(segment.querySelector(".sr-only")?.textContent).toBe("Dark");
});

it("makes a whole row a button that shows its value and a chevron", () => {
  const onclick = vi.fn();
  const { component } = render(SettingsRow, {
    label: "Language",
    icon: "mdi:translate",
    as: "button",
    "aria-haspopup": "dialog",
    onclick,
    control: createRawSnippet(() => ({ render: () => "<span>English</span>" }))
  });
  const row = screen.getByRole("button", { name: "Language English" });
  expect(row.getAttribute("aria-haspopup")).toBe("dialog");
  expect(row.querySelectorAll("svg[aria-hidden='true']").length).toBeGreaterThan(0);
  row.click();
  expect(onclick).toHaveBeenCalledTimes(1);
  expect(component).toBeTruthy();
});

it("lets a label row check the toggle it wraps", () => {
  render(SettingsRow, {
    label: "Reduce motion",
    as: "label",
    control: createRawSnippet(() => ({
      render: () => '<input type="checkbox" class="toggle" />'
    }))
  });
  const toggle = screen.getByRole<HTMLInputElement>("checkbox", { name: "Reduce motion" });
  screen.getByText("Reduce motion").click();
  expect(toggle.checked).toBe(true);
});

it("shares the phone settings panel geometry", () => {
  expect(MOBILE_SETTINGS_PANEL_CLASS).toContain("w-[min(24rem,calc(100vw-1rem))]");
  expect(MOBILE_SETTINGS_PANEL_CLASS).toContain("-end-5");
  expect(MOBILE_SETTINGS_PANEL_CLASS).toContain("max-h-[calc(100dvh-10rem)]");
  expect(SETTINGS_ROWS_CLASS).toContain("divide-y");
});
