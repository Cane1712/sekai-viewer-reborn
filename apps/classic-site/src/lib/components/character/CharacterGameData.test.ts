import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { page } from "$app/state";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ContentSiteTranslator } from "#content/lib/i18n/runtime.js";
import CharacterGameData from "./CharacterGameData.svelte";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  page.url = new URL("http://localhost/");
});

const card = (id: number, prefix: string) => ({
  id,
  prefix,
  assetbundleName: `res021_no${String(id).padStart(3, "0")}`,
  attr: "cute",
  rarityType: "rarity_1",
  trained: false
});

const props = (region: "jp" | "en") => ({
  region,
  characterId: 21,
  locale: "en",
  t: ((key: string) => key) as ContentSiteTranslator,
  ranks: Promise.resolve({ items: [], loadFailed: false }),
  missions: Promise.resolve({ items: [], loadFailed: false }),
  labels: { loading: "Loading", loadError: "Failed", retry: "Retry" }
});

type Pending = {
  url: string;
  signal: AbortSignal | undefined;
  answer: (body: unknown) => void;
  fail: () => void;
};

const stubPendingFetch = (): Pending[] => {
  const pending: Pending[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (url: string, init?: RequestInit) =>
        new Promise<Response>((resolve) =>
          pending.push({
            url: String(url),
            signal: init?.signal ?? undefined,
            answer: (body) => resolve(Response.json(body)),
            fail: () => resolve(new Response(null, { status: 500 }))
          })
        )
    )
  );
  return pending;
};

describe("character game data", () => {
  it("keeps the current region's cards when the previous region answers late", async () => {
    const pending = stubPendingFetch();
    const view = render(CharacterGameData, props("jp"));
    await fireEvent.click(screen.getByRole("button", { name: "character.card" }));
    await view.rerender(props("en"));
    await fireEvent.click(screen.getByRole("button", { name: "character.card" }));

    expect(pending.map((request) => request.url)).toEqual([
      expect.stringContaining("/character/jp/21/cards"),
      expect.stringContaining("/character/en/21/cards")
    ]);
    expect(pending[0]!.signal?.aborted).toBe(true);
    pending[1]!.answer({ items: [card(2, "EN card")] });
    await screen.findByTitle("EN card");
    pending[0]!.answer({ items: [card(1, "JP card")] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(screen.queryByTitle("JP card")).toBeNull();
    expect(screen.getByTitle("EN card")).toBeTruthy();
  });

  it("keeps the current costumes when the previous request fails late", async () => {
    const pending = stubPendingFetch();
    const view = render(CharacterGameData, props("jp"));
    await fireEvent.click(screen.getByRole("button", { name: "character.costume" }));
    await view.rerender(props("en"));
    await fireEvent.click(screen.getByRole("button", { name: "character.costume" }));

    pending[1]!.answer({ body: [], hair: [], head: [] });
    await screen.findByText("character.costumeEmpty");
    pending[0]!.fail();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("character.costumeEmpty")).toBeTruthy();
  });

  it("aborts the request in flight when the page goes away", async () => {
    const pending = stubPendingFetch();
    const view = render(CharacterGameData, props("jp"));
    await fireEvent.click(screen.getByRole("button", { name: "character.card" }));
    view.unmount();

    expect(pending[0]!.signal?.aborted).toBe(true);
  });

  it("asks for spoiler content when the page shows it", async () => {
    page.url = new URL("http://localhost/classic/character/jp/21?spoiler=true");
    const pending = stubPendingFetch();
    render(CharacterGameData, props("jp"));
    await fireEvent.click(screen.getByRole("button", { name: "character.card" }));
    await fireEvent.click(screen.getByRole("button", { name: "character.costume" }));

    expect(pending.map((request) => request.url)).toEqual([
      expect.stringMatching(/\/character\/jp\/21\/cards\?spoiler=true$/),
      expect.stringMatching(/\/character\/jp\/21\/costumes\?spoiler=true$/)
    ]);
  });
});
