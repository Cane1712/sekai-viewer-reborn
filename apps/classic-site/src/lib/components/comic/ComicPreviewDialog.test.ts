import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComicItem } from "#content/lib/domain/comic.js";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import ComicPreviewDialog from "./ComicPreviewDialog.svelte";
import { getComicLanguageImageURL, parseComicLanguage } from "./comic-language.js";

const comics: ComicItem[] = [
  { id: 1001, title: "First", assetbundleName: "comic_0001" },
  { id: 1002, title: "Second", assetbundleName: "comic_0002" }
];

const labels = {
  dialog: "Image viewer",
  close: "Close",
  previous: "Previous image",
  next: "Next image",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  reset: "Reset zoom",
  download: "Download"
};

afterEach(() => cleanup());

describe("comic viewer", () => {
  it("shows the clicked comic of the list in the chosen language with a PNG download", () => {
    render(ComicPreviewDialog, { open: true, index: 1, comics, language: "en", labels });

    const dialog = screen.getByRole("dialog", { name: "Image viewer" });
    const image = dialog.querySelector("img");
    expect(image?.getAttribute("src")).toBe(
      "https://assets.test/sekai-en-assets/comic/one_frame/comic_0002.webp"
    );
    expect(image?.getAttribute("alt")).toBe("Second");
    expect(screen.getByRole("link", { name: "Download" }).getAttribute("href")).toBe(
      "https://assets.test/sekai-en-assets/comic/one_frame/comic_0002.png"
    );
  });

  it("renders nothing while closed", () => {
    render(ComicPreviewDialog, { open: false, comics, language: "ja", labels });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("comic languages", () => {
  it("reads fan translations from the comics bucket and game regions from their own", () => {
    expect(getComicLanguageImageURL("comic_0001", "fr")).toBe(
      "https://assets.test/sekai-comics/fr/comic_0001.png"
    );
    expect(getComicLanguageImageURL("comic_0001", "zht")).toBe(
      "https://assets.test/sekai-tc-assets/comic/one_frame/comic_0001.webp"
    );
    expect(getComicLanguageImageURL(null, "ja")).toBeNull();
  });

  it("starts in the region's own language and ignores unknown values", () => {
    expect(parseComicLanguage(null, "kr")).toBe("kr");
    expect(parseComicLanguage("ru", "jp")).toBe("ru");
    expect(parseComicLanguage("xx", "cn")).toBe("zhs");
  });
});
