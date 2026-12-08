// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import type { Live2dCatalogSummary } from "#lib/live2d/catalog-route-data.js";
import { getLocalI18nMessages, mediaLabI18nNamespaces } from "#lib/i18n/runtime.js";
import Page from "./+page.svelte";

const models = [
  {
    id: "21miku_normal",
    modelName: "21miku_normal_t06",
    modelBase: "21miku_normal",
    characterId: 21,
    characterType: "game_character"
  },
  {
    id: "21miku_april",
    modelName: "21miku_april_t05",
    modelBase: "21miku_april001",
    characterId: 21,
    characterType: "game_character"
  },
  {
    id: "01ichika_school",
    modelName: "01ichika_school_t01",
    modelBase: "01ichika_school",
    characterId: 1,
    characterType: "game_character"
  },
  {
    id: "mob_clerk",
    modelName: "mob_clerk_t01",
    modelBase: "mob_clerk",
    characterId: 7,
    characterType: "mob"
  }
];
const characters = [
  { id: 21, characterType: "game_character", name: "Hatsune Miku", modelCount: 2 },
  { id: 1, characterType: "game_character", name: "Ichika Hoshino", modelCount: 1 },
  { id: 7, characterType: "mob", name: "Clerk", modelCount: 1 }
];

const renderPage = (catalog: Promise<Live2dCatalogSummary>) =>
  render(Page, {
    props: {
      data: {
        uiLocale: "en",
        i18nMessages: getLocalI18nMessages(mediaLabI18nNamespaces),
        catalog,
        characters: Promise.resolve({ characters, overrides: [] })
      } as never
    }
  });
const renderReady = async () => {
  renderPage(Promise.resolve({ status: "ready", models }));
  await screen.findByRole("button", { name: /Ichika Hoshino/ });
};
const modelLinks = () =>
  within(screen.getByRole("tabpanel"))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

describe("Live2D studio page", () => {
  afterEach(cleanup);

  it("opens with the title, the model count, and a model-name search", async () => {
    await renderReady();

    expect(screen.getByRole("heading", { level: 1, name: "Live2D Studio" })).toBeTruthy();
    expect(screen.getByText("4 models; pick a character to open a model preview.")).toBeTruthy();
    const search = within(screen.getByRole("search")).getByLabelText("Search model names");
    // The input itself carries the daisyUI control and its 44px height.
    expect(search.classList.contains("input")).toBe(true);
    expect(search.classList.contains("min-h-11")).toBe(true);
  });

  it("moves between character categories with the arrow, Home, and End keys", async () => {
    await renderReady();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(["Game Character", "Mob Character"]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");

    await fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    await waitFor(() => expect(document.activeElement?.id).toBe("character-type-tab-mob"));
    expect(screen.getByRole("tab", { name: "Mob Character" }).getAttribute("aria-selected")).toBe(
      "true"
    );
    expect(modelLinks()).toEqual(["/live2d/mob_clerk"]);

    await fireEvent.keyDown(document.activeElement as Element, { key: "Home" });
    await waitFor(() =>
      expect(document.activeElement?.id).toBe("character-type-tab-game_character")
    );
    await fireEvent.keyDown(document.activeElement as Element, { key: "End" });
    await waitFor(() => expect(document.activeElement?.id).toBe("character-type-tab-mob"));
  });

  it("selects a character chip and lists its models as links", async () => {
    await renderReady();
    const miku = screen.getByRole("button", { name: /Hatsune Miku/ });
    const ichika = screen.getByRole("button", { name: /Ichika Hoshino/ });

    expect(miku.getAttribute("aria-pressed")).toBe("true");
    expect(ichika.getAttribute("aria-pressed")).toBe("false");
    expect(miku.querySelector("img")?.getAttribute("src")).toBe("/chr_ts/chr_ts_21_g1.png");
    // The row must be the containing block of the chips' visually hidden counts, or
    // they escape its overflow clipping and widen the page on phones.
    const chipRow = miku.closest("ul")!;
    expect(chipRow.classList.contains("relative")).toBe(true);
    expect(chipRow.classList.contains("overflow-x-auto")).toBe(true);
    expect(chipRow.contains(miku.querySelector(".sr-only"))).toBe(true);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("2 models");
    expect(modelLinks()).toEqual(["/live2d/21miku_normal", "/live2d/21miku_april"]);
    expect(screen.getByText("21miku_april001")).toBeTruthy();

    await fireEvent.click(ichika);

    expect(ichika.getAttribute("aria-pressed")).toBe("true");
    expect(miku.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("Ichika Hoshino");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("1 model");
    expect(screen.getByRole("heading", { level: 2 }).textContent).not.toContain("1 models");
    expect(modelLinks()).toEqual(["/live2d/01ichika_school"]);
  });

  it("filters models by name and says when nothing matches", async () => {
    await renderReady();
    const search = screen.getByLabelText("Search model names");

    await fireEvent.input(search, { target: { value: "APRIL" } });

    expect(screen.queryByRole("button", { name: /Ichika Hoshino/ })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Mob Character" })).toBeNull();
    expect(modelLinks()).toEqual(["/live2d/21miku_april"]);

    await fireEvent.input(search, { target: { value: "no such model" } });

    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("No models match your search.");
  });

  it("trims the search and announces the number of matches", async () => {
    await renderReady();
    const liveCount = document.querySelector('[aria-live="polite"]')!;
    expect(liveCount.textContent?.trim()).toBe("");

    await fireEvent.input(screen.getByLabelText("Search model names"), {
      target: { value: "  april " }
    });

    expect(modelLinks()).toEqual(["/live2d/21miku_april"]);
    expect(liveCount.textContent?.trim()).toBe("Matching models: 1");
    expect(screen.getByText("4 models; pick a character to open a model preview.")).toBeTruthy();
  });

  it("restores the chosen character when a search that hid it is cleared", async () => {
    await renderReady();
    const search = screen.getByLabelText("Search model names");
    await fireEvent.click(screen.getByRole("button", { name: /Ichika Hoshino/ }));

    await fireEvent.input(search, { target: { value: "miku" } });
    expect(screen.getByRole("button", { name: /Hatsune Miku/ }).getAttribute("aria-pressed")).toBe(
      "true"
    );

    await fireEvent.input(search, { target: { value: "" } });
    expect(
      screen.getByRole("button", { name: /Ichika Hoshino/ }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(modelLinks()).toEqual(["/live2d/01ichika_school"]);
  });

  it("restores the chosen category when a search that hid it is cleared", async () => {
    await renderReady();
    const search = screen.getByLabelText("Search model names");
    await fireEvent.click(screen.getByRole("tab", { name: "Mob Character" }));

    await fireEvent.input(search, { target: { value: "miku" } });
    expect(screen.queryByRole("tab", { name: "Mob Character" })).toBeNull();

    await fireEvent.input(search, { target: { value: "" } });
    expect(screen.getByRole("tab", { name: "Mob Character" }).getAttribute("aria-selected")).toBe(
      "true"
    );
  });

  it("shows an icon instead of an avatar for characters without a local bust", async () => {
    await renderReady();
    await fireEvent.click(screen.getByRole("tab", { name: "Mob Character" }));

    const clerk = screen.getByRole("button", { name: /Clerk/ });
    expect(clerk.querySelector("img")).toBeNull();
    expect(screen.getByRole("button", { name: /Clerk/ }).textContent).toContain("Clerk");
  });

  it("says the catalog is empty when it has no models", async () => {
    renderPage(Promise.resolve({ status: "ready", models: [] }));

    expect(
      await screen.findByText("0 models; pick a character to open a model preview.")
    ).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("No catalog models are available.");
    expect(screen.queryByRole("search")).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("uses the empty text, not the no-match text, when no model has a known category", async () => {
    renderPage(
      Promise.resolve({
        status: "ready",
        models: [{ ...models[0], id: "odd", characterType: "unknown_type" }]
      } as Live2dCatalogSummary)
    );

    const status = await screen.findByText("No catalog models are available.");
    expect(status.getAttribute("role")).toBe("status");
    expect(screen.queryByText("No models match your search.")).toBeNull();
  });

  it("shows a loading status until the catalog arrives", () => {
    renderPage(new Promise<Live2dCatalogSummary>(() => {}));

    expect(screen.getByRole("status").textContent).toContain("Model catalog");
    expect(screen.queryByRole("search")).toBeNull();
    // The placeholder keeps the loaded rows' frame and grid, hidden from assistive technology.
    const placeholder = document.querySelector('[aria-hidden="true"] .md\\:grid-cols-2');
    expect(placeholder?.className).toContain("lg:grid-cols-3");
    expect(placeholder?.children).toHaveLength(6);
    expect(placeholder?.firstElementChild?.className).toContain("rounded-xl border");
    expect(placeholder?.querySelectorAll(".skeleton").length).toBe(12);
  });

  it("offers a retry when the catalog request fails", async () => {
    renderPage(Promise.reject(new Error("offline")));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Try again" }).getAttribute("href")).toBe("/live2d");
  });
});
