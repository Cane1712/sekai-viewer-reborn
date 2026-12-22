// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Supporter } from "#lib/supporters.js";

vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ locale: "en", t: (key: string) => key, f: (key: string) => key })
}));
const { default: SpecialThanks } = await import("./SpecialThanks.svelte");

const miku: Supporter = {
  name: "Miku",
  level: 4,
  sites: ["Patreon", "afdian"],
  avatar: "/api/supporters/avatars/a"
};
const rin: Supporter = { name: "Rin", level: 4, sites: ["Ko-fi"], avatar: null };
afterEach(cleanup);

describe("SpecialThanks", () => {
  it.each(["support", "now", "settings"] as const)("names each person and site on %s", (place) => {
    render(SpecialThanks, { place, people: [miku, rin] });
    const [first, second] = screen.getAllByRole("listitem");
    expect(first?.textContent).toMatch(/Miku.*Patreon.*support\.afdian/s);
    expect(second?.textContent).toMatch(/Rin.*Ko-fi/s);
    const links = screen.queryAllByRole("link").map((link) => link.textContent?.trim());
    expect(links).toEqual(place === "now" ? ["support.thanks"] : []);
  });

  it.each([1, 2])(
    "leads to /support from Now with %i, also with a tap on the row",
    async (count) => {
      render(SpecialThanks, { place: "now", people: [miku, rin].slice(0, count) });
      const link = screen.getByRole("link", { name: "support.thanks" });
      expect(link.getAttribute("href")).toBe("/support");
      if (count === 1) return;
      const followed = vi.fn((event: Event) => event.preventDefault());
      link.addEventListener("click", followed);
      await fireEvent.click(screen.getByText("Rin"));
      expect(followed).toHaveBeenCalledTimes(1);
    }
  );

  it("shows nothing without anyone", () => {
    const { container } = render(SpecialThanks, { place: "support", people: [] });
    expect(container.textContent).toBe("");
  });

  it("shows the badge in place of a picture that does not load", async () => {
    const { container } = render(SpecialThanks, { place: "support", people: [miku] });
    const image = container.querySelector("img");
    expect(image?.getAttribute("src")).toBe(miku.avatar);
    await fireEvent.error(image as HTMLImageElement);
    expect(container.querySelector("img")).toBeNull();
  });
});
