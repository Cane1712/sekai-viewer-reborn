// What the share sheet shares. It lives in the layer's history entry with the rest of the
// stack, so it must stay plain data (structured-clonable) and is checked when read back.

export type ShareState = {
  /** The item's name, sent with the link where a site takes a text. */
  readonly title: string;
  /** The absolute URL to share. */
  readonly url: string;
  /** A picture of the item (a jacket, card art), shown at the top of the sheet. */
  readonly image: string | null;
};

export const isShareState = (value: unknown): value is ShareState => {
  if (typeof value !== "object" || value === null) return false;
  const state = value as Record<string, unknown>;
  return (
    typeof state.title === "string" &&
    typeof state.url === "string" &&
    /^https?:\/\//.test(state.url) &&
    (state.image === null || typeof state.image === "string")
  );
};
