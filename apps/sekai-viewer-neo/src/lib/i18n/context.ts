import { getContext, setContext } from "svelte";
import type { NeoText } from "./runtime.js";

const TEXT_CONTEXT = Symbol("neo-text");

/** Provides the UI text to the tree; `read` returns the current locale's text. */
export const setTextContext = (read: () => NeoText): void => {
  setContext(TEXT_CONTEXT, read);
};

/** The UI text of the current locale, as a getter that stays reactive. */
export const useText = (): (() => NeoText) => {
  const read = getContext<(() => NeoText) | undefined>(TEXT_CONTEXT);
  if (read === undefined) throw new Error("useText() needs the root layout's text context.");
  return read;
};
