import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LanguagePicker from "./language-picker.svelte";
import LanguagePickerDialog from "./language-picker-dialog.svelte";
import type { LanguagePickerOption, LanguagePickerProps } from "./language-picker.types";

const options: LanguagePickerOption[] = [
  { code: "en", name: "English" },
  { code: "ja-JP", name: "日本語" },
  { code: "ko-KR", name: "한국어" },
  { code: "zh-CN", name: "简体中文" },
  { code: "zh-TW", name: "繁體中文" }
];

const labels = { list: "Interface language" };

const renderPicker = (props: Partial<LanguagePickerProps> = {}) => {
  const onselect = vi.fn();
  const result = render(LanguagePicker, {
    options,
    currentLocale: "ja-JP",
    labels,
    onselect,
    ...props
  });
  return { ...result, onselect };
};

const optionCodes = (container: HTMLElement): (string | null)[] =>
  [...container.querySelectorAll('[role="option"]')].map((option) =>
    option.getAttribute("data-locale")
  );

const option = (name: RegExp) => screen.getByRole("option", { name });

describe("LanguagePicker", () => {
  it("lists every language in order and marks only the current one", () => {
    const { container } = renderPicker();

    expect(screen.getByRole("listbox", { name: labels.list })).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("group")).toBeNull();
    expect(optionCodes(container)).toEqual(["en", "ja-JP", "ko-KR", "zh-CN", "zh-TW"]);

    const current = option(/日本語/);
    expect(screen.getAllByRole("option", { selected: true })).toEqual([current]);
    expect(current.classList).toContain("font-semibold");
    expect(current.querySelector("svg")?.classList).not.toContain("invisible");
    expect(option(/English/).querySelector("svg")?.classList).toContain("invisible");
  });

  it("marks each name with its language and keeps the code as separate secondary text", () => {
    renderPicker();
    const [name, code] = option(/한국어/).querySelectorAll("span");

    expect(name?.textContent).toBe("한국어");
    expect(name?.querySelector("bdi")?.getAttribute("lang")).toBe("ko-KR");
    expect(code?.textContent).toBe("ko-KR");
    expect(code?.classList).toContain("whitespace-nowrap");
    expect(option(/한국어/).classList).toContain("min-h-11");
  });

  it("selects a clicked language", async () => {
    const { onselect } = renderPicker();
    await fireEvent.click(option(/简体中文/));
    expect(onselect).toHaveBeenCalledWith("zh-CN");
  });

  it("makes the current language the only tab stop and focuses it when asked", () => {
    renderPicker({ autofocus: true });
    const current = option(/日本語/);

    expect(
      screen.getAllByRole("option").filter((item) => item.getAttribute("tabindex") === "0")
    ).toEqual([current]);
    expect(document.activeElement).toBe(current);
  });

  it("does not take focus unless asked", () => {
    renderPicker();
    expect(document.activeElement).toBe(document.body);
  });

  it("moves focus with the arrow, Home, and End keys and selects with Enter or Space", async () => {
    const { onselect } = renderPicker({ autofocus: true });

    await fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(option(/한국어/));
    await fireEvent.keyDown(document.activeElement!, { key: "End" });
    expect(document.activeElement).toBe(option(/繁體中文/));
    await fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(option(/繁體中文/));
    await fireEvent.keyDown(document.activeElement!, { key: "Home" });
    expect(document.activeElement).toBe(option(/English/));
    await fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(option(/English/));
    expect(option(/English/).getAttribute("tabindex")).toBe("0");

    await fireEvent.keyDown(document.activeElement!, { key: "Enter" });
    await fireEvent.keyDown(document.activeElement!, { key: " " });
    expect(onselect).toHaveBeenNthCalledWith(1, "en");
    expect(onselect).toHaveBeenNthCalledWith(2, "en");
  });

  it("blocks selection while disabled", async () => {
    const { onselect } = renderPicker({ disabled: true, autofocus: true });
    expect(option(/한국어/).getAttribute("aria-disabled")).toBe("true");

    await fireEvent.click(option(/한국어/));
    await fireEvent.keyDown(document.activeElement!, { key: "Enter" });
    expect(onselect).not.toHaveBeenCalled();
  });
});

describe("LanguagePickerDialog", () => {
  const originalShowModal = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    "showModal"
  );
  const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");

  beforeEach(() => {
    // jsdom has no modal dialogs; mirror the native open/close behavior.
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      }
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true,
      value(this: HTMLDialogElement) {
        if (!this.open) return;
        this.open = false;
        this.dispatchEvent(new Event("close"));
      }
    });
  });

  afterEach(() => {
    for (const [name, descriptor] of [
      ["showModal", originalShowModal],
      ["close", originalClose]
    ] as const) {
      if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, name, descriptor);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
    }
  });

  const renderDialog = (open: boolean) => {
    const onselect = vi.fn();
    const onclose = vi.fn();
    const result = render(LanguagePickerDialog, {
      open,
      title: "Choose language",
      closeLabel: "Close",
      options,
      currentLocale: "en",
      labels,
      onselect,
      onclose
    });
    return { ...result, onselect, onclose, dialog: result.container.querySelector("dialog")! };
  };

  it("renders the picker only while open and closes after a selection", async () => {
    const closed = renderDialog(false);
    expect(closed.dialog.open).toBe(false);
    expect(closed.container.querySelector('[role="listbox"]')).toBeNull();
    closed.unmount();

    const { container, dialog, onselect } = renderDialog(true);
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute("aria-labelledby")).toBe(
      container.querySelector("h2")?.getAttribute("id")
    );
    expect(container.querySelector("h2")?.textContent).toBe("Choose language");
    await fireEvent.click(option(/简体中文/));

    expect(onselect).toHaveBeenCalledWith("zh-CN");
    await tick();
    expect(dialog.open).toBe(false);
    expect(container.querySelector('[role="listbox"]')).toBeNull();
  });

  it("focuses the current language when it opens", async () => {
    renderDialog(true);
    await tick();
    expect(document.activeElement).toBe(option(/English/));
  });

  it("reports every native close to the host", async () => {
    const { dialog, onclose } = renderDialog(true);
    dialog.close();
    await tick();
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it("unmounts the picker when the dialog closes natively", async () => {
    const { container, dialog, onselect } = renderDialog(true);
    const close = container.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!;
    expect(close.closest("form")?.getAttribute("method")).toBe("dialog");

    // Escape, the close button, and the backdrop all close the native dialog.
    dialog.close();
    await tick();
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    expect(onselect).not.toHaveBeenCalled();
  });
});
