import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { beforeAll, describe, expect, it, vi } from "vitest";
import Autocomplete from "./Autocomplete.svelte";

beforeAll(() => {
  // jsdom has no layout.
  Element.prototype.scrollIntoView = () => undefined;
});

const options = [
  { value: "jp", label: "日本" },
  { value: "tw", label: "台湾" }
];

describe("Autocomplete", () => {
  it("leaves keys to an input method while it composes text", async () => {
    const onchange = vi.fn();
    render(Autocomplete, { value: null, options, label: "Region", onchange });
    const input = screen.getByRole("combobox", { name: "Region" });
    await fireEvent.click(input);
    await tick();
    expect(screen.getByRole("listbox")).toBeTruthy();

    const composing = (key: string, init: KeyboardEventInit) => {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
      input.dispatchEvent(event);
      return event;
    };
    expect(composing("ArrowDown", { isComposing: true }).defaultPrevented).toBe(false);
    expect(composing("Enter", { isComposing: true }).defaultPrevented).toBe(false);
    expect(composing("Enter", { keyCode: 229 }).defaultPrevented).toBe(false);
    expect(composing("Escape", { isComposing: true }).defaultPrevented).toBe(false);
    await tick();
    expect(onchange).not.toHaveBeenCalled();
    expect(screen.getByRole("listbox")).toBeTruthy();

    await fireEvent.keyDown(input, { key: "ArrowDown" });
    await fireEvent.keyDown(input, { key: "Enter" });
    expect(onchange).toHaveBeenCalledWith("jp");
  });
});
