import { cleanup, render, screen } from "@testing-library/svelte";
import { createRawSnippet, tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CardDetail } from "#lib/domain/card-detail.js";
import CardDetailHero from "./CardDetailHero.svelte";
import { createCardFrameLabels } from "./card-presentation";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

afterEach(cleanup);

const baseCard = {
  id: "1501",
  title: "Holding the Heat",
  assetBundleName: "res012_no058",
  attr: "cool",
  rarityType: "rarity_4",
  maxLevel: 50,
  trainingMaxLevel: 60,
  maxSkillLevel: 4,
  character: { id: 12, firstName: "Aoyagi", givenName: "Toya", unit: "street" },
  supportUnit: "none",
  cardSupplyType: "term_limited",
  cardSupplyAssetBundleName: null,
  initialSpecialTrainingStatus: null,
  releaseAt: Date.UTC(2026, 10, 30, 2),
  archivePublishedAt: null,
  seq: null,
  flavorText: null,
  gachaPhrase: null,
  skill: null
} satisfies CardDetail;

const labels = {
  type: "Type",
  release: "Release",
  frame: createCardFrameLabels(
    (key) =>
      ({
        "cardRarity.rarity_4": "4 stars",
        "cardRarity.rarity_birthday": "Birthday",
        cool: "Cool"
      })[key] ?? key
  )
};

const media = createRawSnippet(() => ({ render: () => "<div data-testid='hero-media'></div>" }));

const renderHero = (
  card: CardDetail = baseCard,
  unitProfiles: Promise<Record<string, string>> | Record<string, string> = {
    street: "Vivid BAD SQUAD"
  }
) => render(CardDetailHero, { card, region: "jp", uiLocale: "en", unitProfiles, labels, media });

describe("CardDetailHero", () => {
  it("names the card in the page heading beside the art", () => {
    renderHero();

    const heading = screen.getByRole("heading", { level: 1, name: "Holding the Heat" });
    expect(heading).toBeTruthy();
    expect(screen.getByTestId("card-detail-hero").getAttribute("aria-labelledby")).toBe(heading.id);
    expect(screen.getByTestId("hero-media")).toBeTruthy();
    expect(screen.getByText("#1501")).toBeTruthy();
  });

  it("links the character and the unit by name", () => {
    renderHero();

    expect(screen.getByRole("link", { name: "Aoyagi Toya" }).getAttribute("href")).toBe(
      "/character/jp/12"
    );
    const unitLink = screen.getByRole("link", { name: "Vivid BAD SQUAD" });
    expect(unitLink.getAttribute("href")).toBe("/unit/jp/street");
  });

  it("shows the formatted unit code until the unit names arrive", async () => {
    let resolveProfiles!: (profiles: Record<string, string>) => void;
    renderHero(
      baseCard,
      new Promise((resolve) => {
        resolveProfiles = resolve;
      })
    );

    const unit = screen.getByTestId("card-detail-unit");
    expect(unit.textContent?.trim()).not.toBe("Vivid BAD SQUAD");
    resolveProfiles({ street: "Vivid BAD SQUAD" });
    await vi.waitFor(() => expect(unit.textContent?.trim()).toBe("Vivid BAD SQUAD"));
  });

  it("labels the supply type, rarity, and release date for assistive technology", () => {
    renderHero();

    expect(screen.getByTestId("card-detail-supply-type").textContent).toBe("Type: Term Limited");
    const rarity = screen.getByTestId("card-detail-rarity");
    expect(rarity.querySelectorAll('img[src$="/rarity_star_normal.png"]')).toHaveLength(4);
    expect(rarity.textContent?.trim()).toBe("4 stars");
    expect(screen.getByTestId("card-detail-release").textContent).toMatch(/^Release: .*2026/);
    expect(screen.getByText("Cool")).toBeTruthy();
  });

  it("shows one birthday icon and omits missing facts", async () => {
    renderHero({
      ...baseCard,
      rarityType: "rarity_birthday",
      attr: null,
      cardSupplyType: null,
      character: null,
      releaseAt: null
    });
    await tick();

    const rarity = screen.getByTestId("card-detail-rarity");
    expect(rarity.querySelectorAll('img[src$="/rarity_birthday.png"]')).toHaveLength(1);
    expect(screen.queryByTestId("card-detail-supply-type")).toBeNull();
    expect(screen.queryByTestId("card-detail-release")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText("Cool")).toBeNull();
  });
});
