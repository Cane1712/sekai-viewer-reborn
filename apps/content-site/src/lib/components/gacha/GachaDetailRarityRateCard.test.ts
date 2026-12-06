import { cleanup, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import GachaDetailRarityRateCard from "./GachaDetailRarityRateCard.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

afterEach(cleanup);

const labels = {
  title: "Rarity Rates",
  noRatesLabel: "No rates",
  lotteryTypeMap: { normal: "Normal", categorized_wish: "Wish", unknown: "Unknown" },
  region: "jp" as const,
  gachaId: "900",
  probabilityOpenLabel: "View card probabilities",
  probabilityTitle: "Card probabilities",
  probabilityCloseLabel: "Close",
  probabilityInfoLabel: "Notes",
  probabilityDisclaimer: "Disclaimer",
  probabilityNormalLabel: "Normal",
  probabilityWishLabel: "Wish",
  probabilityUnavailableLabel: "Unavailable",
  probabilityLoadingLabel: "Loading",
  probabilityLoadFailedLabel: "Failed",
  probabilityRetryLabel: "Retry",
  probabilityConditionalLabel: "Conditional",
  diagnosticLabels: {},
  cardIdLabel: "Card ID",
  cardAltSuffix: "artwork",
  rarityLabels: { rarity_2: "2★", rarity_3: "3★", rarity_4: "4★" },
  rarityUnknownLabel: "Unknown rarity",
  rateChoiceExplanation: "",
  probabilityShowMoreLabel: "{count} more"
};

const rate = (cardRarityType: string, value: number, lotteryType = "normal") => ({
  cardRarityType,
  rate: value,
  lotteryType
});

describe("GachaDetailRarityRateCard", () => {
  it("draws one bar per rarity, as long as its share", () => {
    const { container } = render(GachaDetailRarityRateCard, {
      ...labels,
      rates: [rate("rarity_4", 3), rate("rarity_3", 8.5), rate("rarity_2", 88.5)]
    });

    const rows = [...container.querySelectorAll("ul > li")];
    expect(rows.map((row) => row.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "4★ 3.00%",
      "3★ 8.50%",
      "2★ 88.50%"
    ]);
    const widths = rows.map(
      (row) => (row.querySelector('[aria-hidden="true"] > span') as HTMLElement).style.width
    );
    expect(widths).toEqual(["3%", "8.5%", "88.5%"]);
    expect(rows[0]?.querySelector(".bg-warning")).not.toBeNull();
  });

  it("sums lottery segments into one bar and lists them under it", () => {
    const { container } = render(GachaDetailRarityRateCard, {
      ...labels,
      rates: [rate("rarity_4", 2), rate("rarity_4", 1, "categorized_wish")]
    });

    const row = container.querySelector("ul > li");
    expect((row?.querySelector('[aria-hidden="true"] > span') as HTMLElement).style.width).toBe(
      "3%"
    );
    expect(row?.textContent).toContain("Normal: 2.00%");
    expect(row?.textContent).toContain("Wish: 1.00%");
  });

  it("keeps a sliver visible for a tiny rate and shows the empty state without rates", () => {
    const { container, rerender, getByText } = render(GachaDetailRarityRateCard, {
      ...labels,
      rates: [rate("rarity_4", 0.1)]
    });

    expect(
      (container.querySelector('ul > li [aria-hidden="true"] > span') as HTMLElement).style.width
    ).toBe("0.5%");

    rerender({ ...labels, rates: [] });
    expect(getByText("No rates")).toBeTruthy();
    expect(container.querySelector("ul")).toBeNull();
  });
});
