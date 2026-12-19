// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import Segmented from "./Segmented.svelte";

afterEach(cleanup);

const options = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
  { value: "c", label: "Gamma" }
] as const;

describe("Segmented", () => {
  it("is one tab stop on the chosen option", () => {
    render(Segmented, { label: "Pick", options, value: "b", onchange: vi.fn() });
    const radios = screen.getAllByRole("radio");
    expect(radios.map((radio) => radio.tabIndex)).toEqual([-1, 0, -1]);
    expect(screen.getByRole("radio", { name: "Beta" }).getAttribute("aria-checked")).toBe("true");
  });

  it("moves and chooses with the arrow keys, Home and End, wrapping around", async () => {
    const onchange = vi.fn();
    render(Segmented, { label: "Pick", options, value: "c", onchange });
    const group = screen.getByRole("radiogroup", { name: "Pick" });
    await fireEvent.keyDown(group, { key: "ArrowRight" });
    await fireEvent.keyDown(group, { key: "Home" });
    await fireEvent.keyDown(group, { key: "End" });
    await fireEvent.keyDown(group, { key: "ArrowUp" });
    expect(onchange.mock.calls.map(([value]) => value)).toEqual(["a", "a", "c", "b"]);
  });

  it("chooses on click", async () => {
    const onchange = vi.fn();
    render(Segmented, { label: "Pick", options, value: "a", onchange });
    await fireEvent.click(screen.getByRole("radio", { name: "Gamma" }));
    expect(onchange).toHaveBeenCalledWith("c");
  });
});
