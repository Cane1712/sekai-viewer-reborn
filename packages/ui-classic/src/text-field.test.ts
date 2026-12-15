import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, it, vi } from "vitest";
import TextField from "./TextField.svelte";

it("forwards events and attributes to the multiline textarea", async () => {
  const oninput = vi.fn();
  const onblur = vi.fn();
  render(TextField, {
    label: "Additional prompt",
    rows: 3,
    value: "",
    name: "prompt",
    maxlength: 500,
    oninput,
    onblur
  });

  const textarea = screen.getByRole("textbox", { name: "Additional prompt" });
  expect(textarea.tagName).toBe("TEXTAREA");
  expect(textarea.getAttribute("name")).toBe("prompt");
  expect(textarea.getAttribute("maxlength")).toBe("500");
  expect(textarea.getAttribute("rows")).toBe("3");

  await fireEvent.input(textarea, { target: { value: "Be brief." } });
  expect(oninput).toHaveBeenCalledTimes(1);
  await fireEvent.blur(textarea);
  expect(onblur).toHaveBeenCalledTimes(1);
});

it("keeps the caller's description and invalid state, adding the helper text", () => {
  render(TextField, {
    label: "Endpoint",
    value: "",
    "aria-describedby": "instructions",
    "aria-invalid": "true",
    helperText: "An https URL"
  });
  const input = screen.getByRole("textbox", { name: "Endpoint" });
  const [instructions, helper] = input.getAttribute("aria-describedby")!.split(" ");
  expect(instructions).toBe("instructions");
  expect(document.getElementById(helper)?.textContent).toBe("An https URL");
  expect(input.getAttribute("aria-invalid")).toBe("true");
});

it("marks the field invalid on error and describes it by the helper text alone", () => {
  render(TextField, { label: "Name", value: "", error: true, helperText: "Required" });
  const input = screen.getByRole("textbox", { name: "Name" });
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toBe(
    "Required"
  );
});
