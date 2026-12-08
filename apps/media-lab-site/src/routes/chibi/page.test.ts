// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import type { ChibiCatalog } from "#lib/chibi/chibi-catalog.js";
import { getLocalI18nMessages, mediaLabI18nNamespaces } from "#lib/i18n/runtime.js";
import Page from "./+page.svelte";

const catalog: ChibiCatalog = {
  status: "ready",
  models: [
    { modelName: "sd_01ichika_normal", family: "main", characterId: 1 },
    { modelName: "v2_sd_01ichika_school", family: "v2", characterId: 1 },
    { modelName: "sd_21miku_normal", family: "main", characterId: 21 },
    { modelName: "sd_mob001", family: "mob", characterId: null }
  ],
  characters: [
    { id: 1, name: "Ichika Hoshino" },
    { id: 21, name: "Hatsune Miku" }
  ]
};

const renderReady = async () => {
  render(Page, {
    props: {
      data: {
        uiLocale: "en",
        i18nMessages: getLocalI18nMessages(mediaLabI18nNamespaces),
        catalog: Promise.resolve(catalog)
      } as never
    }
  });
  await screen.findByRole("tab", { name: /Ichika Hoshino/ });
};
const modelLinks = () =>
  within(screen.getByRole("list"))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

describe("Chibi studio page", () => {
  afterEach(cleanup);

  it("opens with the title, the model count, and the first character's models", async () => {
    await renderReady();

    expect(screen.getByRole("heading", { level: 1, name: "Chibi Studio" })).toBeTruthy();
    expect(screen.getByText("4 models")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: /Ichika Hoshino/ })).toBeTruthy();
    expect(modelLinks()).toEqual(["/chibi/sd_01ichika_normal", "/chibi/v2_sd_01ichika_school"]);
    expect(screen.getByText("Updated model")).toBeTruthy();
    expect(
      screen
        .getByRole("tab", { name: /Ichika Hoshino/ })
        .querySelector("img")
        ?.getAttribute("src")
    ).toBe("/chr_ts/chr_ts_1_g1.png");
  });

  it("shows the catalogue's shape while the catalog loads", () => {
    render(Page, {
      props: {
        data: {
          uiLocale: "en",
          i18nMessages: getLocalI18nMessages(mediaLabI18nNamespaces),
          catalog: new Promise<ChibiCatalog>(() => {})
        } as never
      }
    });

    expect(screen.getByRole("status")).toBeTruthy();
    const placeholder = document.querySelector('[aria-hidden="true"] .md\\:grid-cols-2');
    expect(placeholder?.className).toContain("lg:grid-cols-3");
    expect(placeholder?.children).toHaveLength(6);
    expect(placeholder?.querySelectorAll(".skeleton").length).toBe(12);
  });

  it("filters the loaded models and hides groups without a match", async () => {
    await renderReady();

    await fireEvent.input(screen.getByRole("searchbox", { name: "Search models" }), {
      target: { value: "miku" }
    });

    expect(screen.queryByRole("tab", { name: /Ichika Hoshino/ })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Others" })).toBeNull();
    expect(modelLinks()).toEqual(["/chibi/sd_21miku_normal"]);
    expect(document.querySelector("[aria-live='polite']")?.textContent?.trim()).toBe(
      "1 matching model"
    );

    await fireEvent.input(screen.getByRole("searchbox", { name: "Search models" }), {
      target: { value: "zzz" }
    });

    expect(screen.getByRole("status").textContent).toContain("No models match your search.");
    // The no-match status speaks for itself; the live count stays empty.
    expect(document.querySelector("[aria-live='polite']")?.textContent?.trim()).toBe("");
  });
});
