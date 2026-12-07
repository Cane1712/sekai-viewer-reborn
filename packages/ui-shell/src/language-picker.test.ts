import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LanguagePicker from "./language-picker.svelte";
import LanguagePickerDialog from "./language-picker-dialog.svelte";
import type { LanguagePickerOption, LanguagePickerProps } from "./language-picker.types";

const options: LanguagePickerOption[] = [
  { code: "ar", name: "العربية" },
  { code: "de", name: "Deutsch" },
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "ja-JP", name: "日本語" },
  { code: "zh-TW", name: "繁體中文" }
];

const labels = {
  list: "Interface language",
  search: "Search languages",
  searchPlaceholder: "Search",
  suggested: "Suggested",
  searchHint: "Search for another language by name or region code",
  noMatch: "No matching language"
};

// Minimal stand-ins for the i18n-runtime helpers the apps pass in.
const filterLocales = (query: string): string[] =>
  options
    .filter(({ code, name }) => `${code} ${name}`.toLowerCase().includes(query.toLowerCase()))
    .map(({ code }) => code);
const suggestLocales = (tags: readonly string[]): string[] =>
  tags.map((tag) => (tag.startsWith("ja") ? "ja-JP" : tag.split("-")[0]!));

const renderPicker = (props: Partial<LanguagePickerProps> = {}) => {
  const onselect = vi.fn();
  const result = render(LanguagePicker, {
    options,
    currentLocale: "en",
    labels,
    filterLocales,
    suggestLocales,
    onselect,
    ...props
  });
  return { ...result, onselect, input: screen.getByRole("combobox", { name: labels.search }) };
};

const stubLanguages = (languages: readonly string[]) => {
  vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);
};

const optionCodes = (container: HTMLElement): (string | null)[] =>
  [...container.querySelectorAll('[role="option"]')].map((option) =>
    option.getAttribute("data-locale")
  );

afterEach(() => {
  vi.restoreAllMocks();
});

describe("LanguagePicker", () => {
  it("lists only the current locale with browser suggestions and a search hint", async () => {
    stubLanguages(["en-US", "ja", "de-DE", "fr", "zh-TW", "es"]);
    const { container, input } = renderPicker();
    await tick();

    const suggested = screen.getByRole("group", { name: labels.suggested });
    // Unlisted "fr" and "zh" are skipped; at most three suggestions follow the current locale.
    expect(optionCodes(suggested)).toEqual(["en", "ja-JP", "de", "es"]);
    expect(optionCodes(container)).toEqual(["en", "ja-JP", "de", "es"]);
    expect(screen.getAllByRole("group")).toEqual([suggested]);

    const current = within(suggested).getByRole("option", { name: /English/ });
    expect(current.getAttribute("aria-selected")).toBe("true");
    expect(current.classList).toContain("font-semibold");
    expect(current.querySelector("svg")?.classList).not.toContain("invisible");
    expect(screen.getAllByRole("option", { selected: true })).toEqual([current]);
    expect(
      within(suggested)
        .getByRole("option", { name: /Deutsch/ })
        .getAttribute("aria-selected")
    ).toBe("false");

    const hint = screen.getByText(labels.searchHint);
    expect(input.getAttribute("aria-describedby")).toBe(hint.id);
    expect(screen.getByRole("status").textContent?.trim()).toBe("");
  });

  it("marks each name with its language and keeps the code as separate secondary text", async () => {
    const { container, input } = renderPicker();
    await fireEvent.input(input, { target: { value: "ar" } });
    const option = container.querySelector<HTMLElement>('[id$="-match-ar"]')!;
    const [name, code] = option.querySelectorAll("span");

    const isolatedName = name?.querySelector("bdi");

    expect(name?.textContent).toBe("العربية");
    expect(isolatedName?.getAttribute("lang")).toBe("ar");
    expect(code?.textContent).toBe("ar");
    expect(code?.classList).toContain("whitespace-nowrap");
    expect(option.classList).toContain("min-h-11");
  });

  // SSR renders this state too, since browser languages are only read after mount.
  it("shows the current locale and the hint without browser languages", async () => {
    stubLanguages([]);
    const { container } = renderPicker({ suggestLocales: undefined, currentLocale: "de" });
    await tick();

    expect(optionCodes(screen.getByRole("group", { name: labels.suggested }))).toEqual(["de"]);
    expect(optionCodes(container)).toEqual(["de"]);
    expect(screen.getByText(labels.searchHint)).toBeTruthy();
  });

  it("lists matches in the order the filter ranks them", async () => {
    const { container, input } = renderPicker({ filterLocales: () => ["es", "de", "ar"] });

    await fireEvent.input(input, { target: { value: "e" } });

    expect(optionCodes(container)).toEqual(["es", "de", "ar"]);
  });

  it("filters while searching, hides suggestions and the hint, and explains an empty result", async () => {
    const { container, input } = renderPicker();

    await fireEvent.input(input, { target: { value: "deu" } });
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByText(labels.searchHint)).toBeNull();
    expect(input.hasAttribute("aria-describedby")).toBe(false);
    expect(optionCodes(container)).toEqual(["de"]);
    const match = screen.getByRole("option", { name: /Deutsch/ });
    expect(match.getAttribute("aria-selected")).toBe("false");
    expect(input.getAttribute("aria-activedescendant")).toBe(
      container.querySelector('[data-locale="de"]')?.id
    );
    expect(screen.getByRole("status").textContent?.trim()).toBe("");

    await fireEvent.input(input, { target: { value: "klingon" } });
    expect(optionCodes(container)).toEqual([]);
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
    expect(screen.getByRole("status").textContent?.trim()).toBe(labels.noMatch);

    await fireEvent.input(input, { target: { value: "" } });
    expect(optionCodes(container)).toEqual(["en"]);
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
    expect(screen.getByText(labels.searchHint)).toBeTruthy();
    expect(screen.getByRole("status").textContent?.trim()).toBe("");
  });

  it("marks the current locale as selected among the matches", async () => {
    const { input } = renderPicker();

    await fireEvent.input(input, { target: { value: "e" } });
    expect(
      screen.getAllByRole("option", { selected: true }).map((option) => option.dataset.locale)
    ).toEqual(["en"]);
  });

  it("moves through visible options with the arrow keys and selects with Enter", async () => {
    stubLanguages(["ar", "de"]);
    const { container, input, onselect } = renderPicker();
    await tick();
    expect(optionCodes(container)).toEqual(["en", "ar", "de"]);
    const ids = [...container.querySelectorAll('[role="option"]')].map((option) => option.id);

    await fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-activedescendant")).toBe(ids[0]);
    await fireEvent.keyDown(input, { key: "ArrowDown" });
    await fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-activedescendant")).toBe(ids[2]);
    await fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.getAttribute("aria-activedescendant")).toBe(ids[1]);
    expect(document.getElementById(ids[1]!)?.classList).toContain("bg-base-content/10");

    await fireEvent.keyDown(input, { key: "Enter" });
    expect(onselect).toHaveBeenCalledWith("ar");
  });

  it("stops at both ends and starts from the last option going up", async () => {
    stubLanguages(["ar", "de"]);
    const { container, input, onselect } = renderPicker();
    await tick();
    const ids = [...container.querySelectorAll('[role="option"]')].map((option) => option.id);

    await fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.getAttribute("aria-activedescendant")).toBe(ids.at(-1));
    await fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-activedescendant")).toBe(ids.at(-1));
    for (let step = 0; step < ids.length + 2; step += 1) {
      await fireEvent.keyDown(input, { key: "ArrowUp" });
    }
    expect(input.getAttribute("aria-activedescendant")).toBe(ids[0]);

    await fireEvent.keyDown(input, { key: "Escape" });
    await fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onselect).not.toHaveBeenCalled();
  });

  it("ignores keys that belong to an IME composition, including Safari's keyCode 229", async () => {
    stubLanguages([]);
    const { input, onselect } = renderPicker();
    await tick();

    await fireEvent.keyDown(input, { key: "ArrowDown", keyCode: 229 });
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
    await fireEvent.keyDown(input, { key: "ArrowDown" });
    await fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    expect(onselect).not.toHaveBeenCalled();
    await fireEvent.keyDown(input, { key: "Enter" });
    expect(onselect).toHaveBeenCalledWith("en");
  });

  it("clears a non-empty search on the first Escape and lets an empty one through", async () => {
    const hostKeydown = vi.fn();
    document.addEventListener("keydown", hostKeydown);
    const { container, input } = renderPicker();

    await fireEvent.input(input, { target: { value: "deu" } });
    const clearing = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true
    });
    input.dispatchEvent(clearing);
    await tick();
    expect(clearing.defaultPrevented).toBe(true);
    expect(hostKeydown).not.toHaveBeenCalled();
    expect((input as HTMLInputElement).value).toBe("");
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
    expect(optionCodes(container)).toEqual(["en"]);

    const closing = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true
    });
    input.dispatchEvent(closing);
    expect(closing.defaultPrevented).toBe(false);
    expect(hostKeydown).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", hostKeydown);
  });

  it("ignores Enter without a highlighted option", async () => {
    const { input, onselect } = renderPicker();
    const event = new KeyboardEvent("keydown", { key: "Enter", cancelable: true });
    input.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(onselect).not.toHaveBeenCalled();
  });

  it("selects a clicked option and keeps focus in the search field", async () => {
    const { container, input, onselect } = renderPicker({ autofocus: true });
    expect(document.activeElement).toBe(input);
    await fireEvent.input(input, { target: { value: "ja" } });
    const option = container.querySelector<HTMLElement>('[id$="-match-ja-JP"]')!;

    const mousedown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    option.dispatchEvent(mousedown);
    expect(mousedown.defaultPrevented).toBe(true);
    await fireEvent.click(option);
    expect(onselect).toHaveBeenCalledWith("ja-JP");
  });

  it("selects an option focused by assistive technology with Enter or Space", async () => {
    const { container, input, onselect } = renderPicker();
    await fireEvent.input(input, { target: { value: "esp" } });
    const option = container.querySelector<HTMLElement>('[id$="-match-es"]')!;

    await fireEvent.keyDown(option, { key: "Tab" });
    expect(onselect).not.toHaveBeenCalled();
    await fireEvent.keyDown(option, { key: "Enter" });
    await fireEvent.keyDown(option, { key: " " });
    expect(onselect).toHaveBeenNthCalledWith(1, "es");
    expect(onselect).toHaveBeenNthCalledWith(2, "es");
  });

  it("does not take focus unless asked", () => {
    const { input } = renderPicker();
    expect(document.activeElement).not.toBe(input);
  });

  it("blocks selection while disabled", async () => {
    const { container, input, onselect } = renderPicker({ disabled: true });
    await fireEvent.input(input, { target: { value: "deu" } });
    const option = container.querySelector<HTMLElement>('[id$="-match-de"]')!;
    expect(option.getAttribute("aria-disabled")).toBe("true");

    await fireEvent.click(option);
    await fireEvent.keyDown(input, { key: "ArrowDown" });
    await fireEvent.keyDown(input, { key: "Enter" });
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
      filterLocales,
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
    await fireEvent.input(screen.getByRole("combobox", { name: labels.search }), {
      target: { value: "deu" }
    });
    await fireEvent.click(container.querySelector<HTMLElement>('[id$="-match-de"]')!);

    expect(onselect).toHaveBeenCalledWith("de");
    await tick();
    expect(dialog.open).toBe(false);
    expect(container.querySelector('[role="listbox"]')).toBeNull();
  });

  it("reports every native close to the host", async () => {
    const { dialog, onclose } = renderDialog(true);
    dialog.close();
    await tick();
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it("keeps the dialog open when Escape only clears the search", async () => {
    const { dialog, onclose } = renderDialog(true);
    const input = screen.getByRole("combobox", { name: labels.search });
    const escape = () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
      );
      const cancel = new Event("cancel", { cancelable: true });
      dialog.dispatchEvent(cancel);
      return cancel;
    };

    await fireEvent.input(input, { target: { value: "deu" } });
    expect(escape().defaultPrevented).toBe(true);
    await tick();
    expect((input as HTMLInputElement).value).toBe("");
    expect(dialog.open).toBe(true);

    // With the search empty, Escape cancels the dialog as usual.
    expect(escape().defaultPrevented).toBe(false);
    expect(onclose).not.toHaveBeenCalled();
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
