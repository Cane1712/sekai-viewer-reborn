import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import ContentTrans from "./ContentTrans.svelte";

describe("ContentTrans", () => {
  // Game text is not interface text: it stays visible while the visitor's language loads.
  it("keeps the original and the translation readable while the interface text is pending", () => {
    render(ContentTrans, { props: { original: "Original", translated: "Translated" } });
    expect(screen.getByText("Original").hasAttribute("data-i18n-keep")).toBe(true);
    expect(screen.getByText("Translated").hasAttribute("data-i18n-keep")).toBe(true);
  });
});
