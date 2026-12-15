import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StampItem } from "#content/lib/domain/stamp.js";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import StampPreviewDialog from "./StampPreviewDialog.svelte";

afterEach(() => cleanup());

const stamp: StampItem = {
  id: 38,
  name: "[スタンプ]咲希：Hello!",
  characterIds: [2],
  category: "character",
  stampType: "normal",
  assetbundleName: "stamp0038",
  description: "A stamp shop reward"
};

const t = (key: string): string =>
  ({
    "stamp.previewName": "Name",
    "stamp.previewCharacters": "Characters",
    "stamp.previewObtain": "How to obtain",
    "stamp.previewDownload": "Download",
    "stamp.previewOpenInNewWindow": "Open image in new window",
    "shared.action.close": "Close",
    imageUnavailable: "Image unavailable"
  })[key] ?? key;

describe("StampPreviewDialog", () => {
  it("shows the stamp, its characters and how to obtain it, with its files", () => {
    render(StampPreviewDialog, {
      open: true,
      stamp,
      region: "jp",
      characters: [{ id: 2, name: "Saki Tenma" }] as never,
      t
    });

    const dialog = screen.getByRole("dialog", { name: "Hello!" });
    expect(within(dialog).getByRole("img", { name: "Hello!" }).getAttribute("src")).toBe(
      "https://assets.test/sekai-jp-assets/stamp/stamp0038/stamp0038.webp"
    );
    expect(within(dialog).getByText("Saki Tenma")).toBeTruthy();
    expect(within(dialog).getByText("A stamp shop reward")).toBeTruthy();
    const png = within(dialog)
      .getAllByRole("link")
      .find((link) => link.hasAttribute("download"));
    expect(png?.getAttribute("href")).toBe(
      "https://assets.test/sekai-jp-assets/stamp/stamp0038/stamp0038.png"
    );
  });

  it("closes from its Close button", async () => {
    const view = render(StampPreviewDialog, { open: true, stamp, region: "jp", characters: [], t });

    await fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await view.rerender({ open: false, stamp, region: "jp", characters: [], t });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
