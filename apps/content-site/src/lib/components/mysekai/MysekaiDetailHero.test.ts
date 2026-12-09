import { cleanup, render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { STAGE_CARD_CLASS, STAGE_TITLE_CLASS } from "#lib/styles/stage-card.js";
import MysekaiDetailHero from "./MysekaiDetailHero.svelte";

afterEach(cleanup);

const media = createRawSnippet(() => ({ render: () => "<img src='/item.webp' alt='' />" }));

describe("MysekaiDetailHero", () => {
  it("uses the stage card without a backdrop and keeps the image frame small", () => {
    render(MysekaiDetailHero, { title: "Wooden chair", media });

    const hero = screen.getByTestId("detail-hero");
    const heading = screen.getByRole("heading", { level: 1, name: "Wooden chair" });
    expect(hero.className).toBe(STAGE_CARD_CLASS);
    expect(hero.getAttribute("aria-labelledby")).toBe(heading.id);
    expect(heading.className).toBe(STAGE_TITLE_CLASS);
    // The game's 128–152px images stay at their natural size in a 10rem (11rem) frame.
    expect(screen.getByTestId("detail-hero-frame").classList).toContain("size-40");
    expect(screen.queryByTestId("detail-hero-backdrop")).toBeNull();
  });

  it("is an unlabelled placeholder of the same card without a title", () => {
    render(MysekaiDetailHero, {});

    const hero = screen.getByTestId("detail-hero");
    expect(hero.className).toBe(STAGE_CARD_CLASS);
    expect(hero.hasAttribute("aria-labelledby")).toBe(false);
    expect(screen.queryByRole("heading")).toBeNull();
  });
});
