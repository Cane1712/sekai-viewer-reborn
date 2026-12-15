import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { beforeAll, expect, it } from "vitest";
import Menu from "./Menu.svelte";
import Select from "./Select.svelte";

// Popups are appended to `document.body`, after everything else. Tab must leave them from the
// element that opened them, so focus is put back there and the browser's own move goes ahead.

beforeAll(() => {
  // jsdom has no layout.
  Element.prototype.scrollIntoView = () => undefined;
});

it("Select returns focus to its button on Tab and lets the browser move on", async () => {
  render(Select, {
    value: "jp",
    label: "Region",
    options: [
      { value: "jp", label: "Japan" },
      { value: "en", label: "Global" }
    ]
  });
  const button = screen.getByRole("combobox", { name: /Region/ });
  await fireEvent.click(button);
  const list = await screen.findByRole("listbox");
  expect(document.activeElement).toBe(list);

  for (const shiftKey of [false, true]) {
    if (shiftKey) {
      await fireEvent.click(button);
      expect(document.activeElement).toBe(await screen.findByRole("listbox"));
    }
    const tab = new KeyboardEvent("keydown", {
      key: "Tab",
      shiftKey,
      bubbles: true,
      cancelable: true
    });
    document.activeElement!.dispatchEvent(tab);
    await tick();
    expect(document.activeElement).toBe(button);
    expect(tab.defaultPrevented).toBe(false);
    expect(screen.queryByRole("listbox")).toBeNull();
  }
});

it("Menu returns focus to its anchor on Tab", async () => {
  const anchor = document.createElement("button");
  document.body.append(anchor);
  render(Menu, { props: { open: true, anchor, ariaLabel: "More" } });
  const menu = await screen.findByRole("menu", { name: "More" });
  menu.focus();

  const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
  menu.dispatchEvent(tab);
  await tick();
  expect(document.activeElement).toBe(anchor);
  expect(tab.defaultPrevented).toBe(false);
  expect(screen.queryByRole("menu")).toBeNull();
  anchor.remove();
});
