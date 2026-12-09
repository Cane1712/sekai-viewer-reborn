import commonMessages from "@platform/i18n-source/content-site/common.json";
import virtualLiveMessages from "@platform/i18n-source/content-site/virtual-live.json";
import sharedMessages from "@platform/i18n-source/shared/shared.json";
import { cleanup, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent } from "@testing-library/svelte";
import type { VirtualLiveDetail } from "#lib/domain/virtual-live.js";
import { createI18nTranslator } from "#lib/i18n/runtime.js";
import VirtualLiveDetailHero from "./VirtualLiveDetailHero.svelte";
import { STAGE_CARD_CLASS, STAGE_CONTENT_MEDIA_CLASS } from "#lib/styles/stage-card.js";

vi.mock("$app/env/public", () => ({
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  PUBLIC_SEKAI_I18N_BASE_URL: ""
}));

const now = Date.UTC(2026, 11, 6, 12);
const day = 86_400_000;
const t = createI18nTranslator("en", {
  ...sharedMessages,
  ...commonMessages,
  ...virtualLiveMessages
});

const live = (overrides: Partial<VirtualLiveDetail> = {}): VirtualLiveDetail =>
  ({
    id: "812",
    name: "Spark the Pulse After Live",
    virtualLiveType: "normal",
    assetBundleName: "vlive_812",
    groupAssetBundleName: null,
    startAt: now - day,
    endAt: now + day,
    waitingRoom: null,
    ...overrides
  }) as VirtualLiveDetail;

const renderHero = (value: VirtualLiveDetail, nowMs = now) =>
  render(VirtualLiveDetailHero, {
    live: value,
    region: "jp",
    uiLocale: "en",
    nowMs,
    typeLabel: "Normal",
    t
  });

afterEach(cleanup);

describe("VirtualLiveDetailHero", () => {
  it("names the live in the page heading beside its type, status, and ID", () => {
    const { getByRole, getByTestId } = renderHero(live());

    expect(getByRole("heading", { level: 1, name: "Spark the Pulse After Live" })).toBeTruthy();
    const hero = getByTestId("virtual-live-detail-hero");
    expect(hero.textContent).toContain("Normal");
    expect(hero.textContent).toContain("#812");
    expect(getByTestId("virtual-live-detail-status").textContent).toBe("Ongoing");
  });

  it("uses the stage card without a backdrop, with the banner at its own size", () => {
    const { getByTestId, queryByTestId } = renderHero(live());

    const hero = getByTestId("virtual-live-detail-hero");
    expect(hero.className).toBe(STAGE_CARD_CLASS);
    expect(hero.firstElementChild?.className).toBe(STAGE_CONTENT_MEDIA_CLASS);
    expect(hero.querySelector(".max-w-198.aspect-33\\/10")).not.toBeNull();
    expect(queryByTestId("detail-hero-backdrop")).toBeNull();
  });

  it("follows the clock it is given", () => {
    expect(
      renderHero(live(), now - 2 * day).getByTestId("virtual-live-detail-status").textContent
    ).toBe("Upcoming");
    cleanup();
    expect(
      renderHero(live(), now + 2 * day).getByTestId("virtual-live-detail-status").textContent
    ).toBe("Ended");
  });

  it("lists the start, the end, and the waiting room only when the live has one", () => {
    const without = renderHero(live());
    expect(without.getByTestId("virtual-live-detail-facts").querySelectorAll("dt")).toHaveLength(2);
    cleanup();

    const withRoom = renderHero(
      live({
        waitingRoom: {
          id: 1,
          virtualLiveId: 812,
          assetBundleName: null,
          lobbyAssetBundleName: null,
          startAt: now - day - 3_600_000,
          endAt: now + day
        }
      })
    );
    const labels = [
      ...withRoom.getByTestId("virtual-live-detail-facts").querySelectorAll("dt")
    ].map((label) => label.textContent?.trim());
    expect(labels).toEqual(["Start", "End", "Waiting Room"]);
  });

  it("opens the banner preview from the banner", async () => {
    const showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    HTMLDialogElement.prototype.showModal = showModal;
    const { container, getByRole } = renderHero(live());

    expect(container.querySelector("dialog")?.hasAttribute("open")).toBe(false);
    await fireEvent.click(
      getByRole("button", { name: /Spark the Pulse After Live virtual live banner/ })
    );
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(container.querySelector("dialog")?.hasAttribute("open")).toBe(true);
  });

  it("has no status chip for a live without an end once it has started", () => {
    const { getByRole, queryByTestId } = renderHero(live({ endAt: null }));

    expect(getByRole("heading", { level: 1 })).toBeTruthy();
    expect(queryByTestId("virtual-live-detail-status")).toBeNull();
  });

  it("leaves the waiting room out when it has no times", () => {
    const { getByTestId } = renderHero(
      live({
        waitingRoom: {
          id: 1,
          virtualLiveId: 812,
          assetBundleName: null,
          lobbyAssetBundleName: null,
          startAt: null,
          endAt: null
        }
      })
    );

    expect(getByTestId("virtual-live-detail-facts").querySelectorAll("dt")).toHaveLength(2);
  });
});
