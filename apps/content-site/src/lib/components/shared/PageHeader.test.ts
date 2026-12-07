import { cleanup, render } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import PageHeader from "./PageHeader.svelte";

// The `.page-header-actions` rule (app.css) hides the row below md when this selector matches.
const HIDDEN_ON_PHONES = ":not(:has(> :not([data-region-switcher])))";

const renderActions = (html: string) => {
  const { container } = render(PageHeader, {
    breadcrumbs: [{ label: "Home", href: "/" }, { label: "Cards" }],
    actions: createRawSnippet(() => ({ render: () => html }))
  });
  return container.querySelector<HTMLElement>(".page-header-actions")!;
};

afterEach(cleanup);

describe("PageHeader actions row", () => {
  it("uses the selector of the page-header-actions rule", () => {
    const appCss = readFileSync(resolve(import.meta.dirname, "../../../app.css"), "utf8");
    expect(appCss).toContain(`.page-header-actions${HIDDEN_ON_PHONES}`);
  });

  it("hides on phones when it holds only the region switch", () => {
    const actions = renderActions("<div data-region-switcher><span>JP</span></div>");
    expect(actions.matches(HIDDEN_ON_PHONES)).toBe(true);
  });

  it("stays on phones when it holds another action, such as the dev debug button", () => {
    const actions = renderActions("<div data-region-switcher><span>JP</span></div>");
    // A raw snippet renders one element, so add the debug button beside the switch by hand.
    const debugButton = document.createElement("button");
    debugButton.textContent = "Debug JSON";
    actions.prepend(debugButton);
    expect(actions.matches(HIDDEN_ON_PHONES)).toBe(false);
  });
});
