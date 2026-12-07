import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MysekaiShopItem } from "#lib/domain/mysekai.js";
import "#lib/icons/mdi.js";

const kit = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  refreshAll: vi.fn(async () => {}),
  url: new URL("http://localhost/mysekai/shop/jp")
}));
vi.mock("$app/navigation", () => ({ goto: kit.goto, refreshAll: kit.refreshAll }));
vi.mock("$app/state", () => ({
  page: {
    get url() {
      return kit.url;
    },
    data: {},
    state: {}
  }
}));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import ShopPage from "./+page.svelte";

type PageData = ComponentProps<typeof ShopPage>["data"];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  kit.url = new URL("http://localhost/mysekai/shop/jp");
});

const messages: Record<string, string> = {
  "shared.shell.home": "Home",
  "navigation.mysekaiShop": "Secret Shop",
  "mysekai.all": "All",
  "mysekai.empty": "Nothing matches.",
  "mysekai.error": "This list could not be loaded.",
  "mysekai.loading": "Loading...",
  "mysekai.quantity": "×{quantity}",
  "mysekai.results": "Results",
  "shared.action.tryAgain": "Try again",
  "mysekai.searchAction": "Search",
  "mysekai.shop.count": "{count, plural, one {# item} other {# items}}",
  "mysekai.shop.limitPerPass": "{count} per World Pass",
  "mysekai.shop.noLimit": "No purchase limit",
  "mysekai.shop.price": "Price",
  "mysekai.shop.search": "Search the shop",
  "mysekai.shopType": "Shop section",
  "mysekai.shopType.material": "Materials",
  "mysekai.shopType.tool": "Tools"
};

const items: MysekaiShopItem[] = [
  {
    id: 1,
    mysekaiShopType: "material",
    mysekaiShopExchangeLimitType: "limited_per_mysekai_colorful_pass",
    mysekaiShopExchangeLimitValue: 3,
    costs: [{ resourceType: "jewel", quantity: 500 }],
    resources: [
      {
        resourceId: 7,
        name: "Diamond",
        resourceQuantity: 1,
        resourceType: "mysekai_material",
        assetbundleName: "item_mineral_7"
      }
    ]
  },
  {
    id: 2,
    mysekaiShopType: "material",
    mysekaiShopExchangeLimitType: "none",
    costs: [{ resourceType: "jewel", quantity: 1000 }],
    resources: [
      {
        resourceId: 1,
        name: "Wood of Feelings",
        resourceQuantity: 15,
        resourceType: "mysekai_material"
      }
    ]
  },
  {
    id: 3,
    mysekaiShopType: "tool",
    costs: [{ resourceType: "jewel", quantity: 100 }],
    resources: [{ name: "Axe", resourceQuantity: 1, resourceType: "mysekai_tool" }]
  }
];

const renderPage = (
  search = "",
  list: Promise<MysekaiShopItem[] | null> = Promise.resolve(items)
) => {
  kit.url = new URL(`http://localhost/mysekai/shop/jp${search}`);
  return render(ShopPage, {
    data: {
      region: "jp",
      items: list,
      uiLocale: "en",
      i18nMessages: messages,
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData,
    params: { region: "jp" },
    form: null
  });
};

describe("MySekai secret shop page", () => {
  it("names the page, counts the items, and shows each item's limit and price", async () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Secret Shop" })).toBeTruthy();
    expect(await screen.findByText("3 items")).toBeTruthy();
    const diamond = screen.getByRole("link", { name: /Diamond/ });
    expect(diamond.getAttribute("href")).toBe("/mysekai/material/jp/7");
    expect(within(diamond).getByText("3 per World Pass")).toBeTruthy();
    expect(diamond.textContent).toContain("500");

    const wood = screen.getByRole("link", { name: /Wood of Feelings ×15/ });
    expect(within(wood).getByText("No purchase limit")).toBeTruthy();
    expect(wood.textContent).toContain("1,000");

    // Tools have no page, and an item without a limit type names no limit.
    const axe = screen.getByText("Axe").closest("li")!;
    expect(within(axe).queryByRole("link")).toBeNull();
    expect(axe.textContent).not.toContain("limit");
  });

  it("switches sections from the tabs, by pointer and by arrow key", async () => {
    renderPage("?name=wood");
    const tablist = screen.getByRole("tablist", { name: "Shop section" });
    const all = within(tablist).getByRole("tab", { name: "All" });
    expect(
      within(tablist)
        .getAllByRole("tab")
        .map((tab) => tab.textContent?.trim())
    ).toEqual(["All", "Materials", "Tools"]);
    expect(all.getAttribute("aria-selected")).toBe("true");
    expect(all.tabIndex).toBe(0);

    await fireEvent.click(within(tablist).getByRole("tab", { name: "Tools" }));
    expect(kit.goto).toHaveBeenLastCalledWith("/mysekai/shop/jp?type=tool&name=wood", {
      reset: false
    });

    await fireEvent.keyDown(all, { key: "ArrowLeft" });
    expect(kit.goto).toHaveBeenLastCalledWith("/mysekai/shop/jp?type=tool&name=wood", {
      reset: false
    });
    expect(document.activeElement).toBe(within(tablist).getByRole("tab", { name: "Tools" }));
  });

  it("shows the chosen section in a tabpanel labelled by its tab", async () => {
    renderPage("?type=tool");

    const tools = screen.getByRole("tab", { name: "Tools" });
    expect(tools.getAttribute("aria-selected")).toBe("true");
    const panel = screen.getByRole("tabpanel");
    expect(panel.id).toBe("shop-results");
    expect(panel.getAttribute("aria-labelledby")).toBe(tools.id);
    expect(await within(panel).findByText("Axe")).toBeTruthy();
    expect(within(panel).queryByText("Diamond")).toBeNull();
    expect(screen.getByText("1 item")).toBeTruthy();

    await fireEvent.keyDown(tools, { key: "Home" });
    expect(kit.goto).toHaveBeenLastCalledWith("/mysekai/shop/jp", { reset: false });
  });

  it("keeps the error state inside the tabpanel without a count", async () => {
    renderPage("", Promise.resolve(null));

    const panel = screen.getByRole("tabpanel");
    expect(await within(panel).findByText("This list could not be loaded.")).toBeTruthy();
    expect(screen.queryByText(/items$/)).toBeNull();
  });
});
