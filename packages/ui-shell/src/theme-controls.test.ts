import { render, screen, within } from "@testing-library/svelte";
import { expect, it, vi } from "vitest";
import ThemeControls from "./theme-controls.svelte";
import {
  applyDocumentTheme,
  getThemeColor,
  normalizeThemeMode,
  normalizeThemeName,
  parseThemeName,
  resolveThemeMode,
  themeNames
} from "./theme-controls.types";

const labels = {
  miku: "Hatsune Miku",
  rin: "Kagamine Rin",
  len: "Kagamine Len",
  luka: "Megurine Luka",
  meiko: "MEIKO",
  kaito: "KAITO",
  auto: "Auto",
  light: "Light",
  dark: "Dark"
};

it("normalizes unsupported theme preferences", () => {
  expect(normalizeThemeMode("dark")).toBe("dark");
  expect(normalizeThemeMode("unexpected")).toBe("auto");
  expect(normalizeThemeMode(null)).toBe("auto");
  expect(normalizeThemeName("kaito")).toBe("kaito");
  expect(normalizeThemeName("unexpected")).toBe("miku");
  expect(normalizeThemeName("constructor")).toBe("miku");
  expect(normalizeThemeName(null)).toBe("miku");
});

it("reads the palettes of earlier releases as their successors", () => {
  expect(parseThemeName("default")).toBe("miku");
  expect(parseThemeName("mint")).toBe("miku");
  expect(parseThemeName("sakura")).toBe("luka");
  expect(parseThemeName("len")).toBe("len");
  expect(parseThemeName("toString")).toBeNull();
  expect(normalizeThemeName("sakura")).toBe("luka");
});

it("names the six Virtual Singer palettes after the game's colour codes", () => {
  expect(themeNames).toEqual(["miku", "rin", "len", "luka", "meiko", "kaito"]);
  expect(themeNames.map(getThemeColor)).toEqual([
    "#33ccbb",
    "#ffcc11",
    "#ffee11",
    "#ffbbcc",
    "#dd4444",
    "#3366cc"
  ]);
});

it("resolves and applies a theme to an element with a dataset", () => {
  const classes = new Set<string>();
  const element = {
    dataset: {} as DOMStringMap,
    classList: {
      toggle: (name: string, enabled: boolean) =>
        enabled ? classes.add(name) : classes.delete(name)
    },
    setAttribute: vi.fn()
  } as unknown as HTMLElement;

  expect(resolveThemeMode("auto", "dark")).toBe("dark");
  expect(resolveThemeMode("light", "dark")).toBe("light");
  expect(applyDocumentTheme(element, "luka", "auto", "dark")).toBe("dark");
  expect(element.dataset.theme).toBe("luka");
  expect(classes.has("dark")).toBe(true);
  expect(element.setAttribute).not.toHaveBeenCalled();
});

it("delegates palette and mode selections to its controlled callbacks", async () => {
  const onThemeNameChange = vi.fn();
  const onThemeModeChange = vi.fn();
  render(ThemeControls, {
    themeName: "miku",
    themeMode: "auto",
    paletteLabel: "Palette",
    modeLabel: "Mode",
    labels,
    onThemeNameChange,
    onThemeModeChange
  });

  const palette = screen.getByRole("group", { name: "Palette" });
  const swatches = within(palette).getAllByRole("button");
  expect(swatches.map((swatch) => swatch.textContent?.trim())).toEqual(
    themeNames.map((name) => labels[name])
  );
  expect(swatches.map((swatch) => swatch.getAttribute("aria-pressed"))).toEqual([
    "true",
    "false",
    "false",
    "false",
    "false",
    "false"
  ]);
  // The chosen swatch is marked by a check, not by its colour alone.
  expect(swatches[0]!.querySelector("svg")).not.toBeNull();
  expect(swatches[1]!.querySelector("svg")).toBeNull();

  await screen.getByRole("button", { name: "Megurine Luka" }).click();
  expect(onThemeNameChange).toHaveBeenCalledWith("luka");
  const mode = screen.getByRole("combobox", { name: "Mode" }) as HTMLSelectElement;
  await mode.click();
  mode.value = "dark";
  mode.dispatchEvent(new Event("change", { bubbles: true }));
  expect(onThemeModeChange).toHaveBeenCalledWith("dark");
});

it("does not pass unexpected select values to the mode callback", async () => {
  const onThemeModeChange = vi.fn();
  render(ThemeControls, {
    themeName: "miku",
    themeMode: "auto",
    paletteLabel: "Palette",
    modeLabel: "Mode",
    labels,
    onThemeNameChange: vi.fn(),
    onThemeModeChange
  });
  const mode = screen.getByRole("combobox", { name: "Mode" }) as HTMLSelectElement;
  mode.value = "unexpected";
  mode.dispatchEvent(new Event("change", { bubbles: true }));
  expect(onThemeModeChange).not.toHaveBeenCalled();
});

it("lays out the palette and the mode as two labelled settings rows", async () => {
  const onThemeNameChange = vi.fn();
  const onThemeModeChange = vi.fn();
  render(ThemeControls, {
    themeName: "kaito",
    themeMode: "light",
    paletteLabel: "Theme",
    modeLabel: "Appearance",
    labels,
    layout: "rows",
    onThemeNameChange,
    onThemeModeChange
  });

  const palette = screen.getByRole("group", { name: "Theme" });
  expect(within(palette).getAllByRole("button")).toHaveLength(6);
  expect(within(palette).getByRole("button", { name: "KAITO" }).getAttribute("aria-pressed")).toBe(
    "true"
  );
  within(palette).getByRole("button", { name: "Kagamine Rin" }).click();
  expect(onThemeNameChange).toHaveBeenCalledWith("rin");

  const mode = screen.getByRole("group", { name: "Appearance" });
  const modes = within(mode).getAllByRole("button");
  expect(modes.map((button) => button.textContent?.trim())).toEqual(["Auto", "Light", "Dark"]);
  expect(modes.map((button) => button.title)).toEqual(["Auto", "Light", "Dark"]);
  expect(within(mode).getByRole("button", { name: "Light" }).getAttribute("aria-pressed")).toBe(
    "true"
  );
  within(mode).getByRole("button", { name: "Dark" }).click();
  expect(onThemeModeChange).toHaveBeenCalledWith("dark");
  expect(screen.queryByRole("combobox")).toBeNull();
});
