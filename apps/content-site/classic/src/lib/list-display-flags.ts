// The "show spoiler content" and "ongoing first" settings live in the browser while the server
// orders and filters by the URL, so the event, gacha and virtual live lists copy them into it. An
// explicit `ongoing_first` in the address wins for that visit (a shared link keeps its order);
// spoilers always follow the visitor's setting, so a link cannot reveal them.

export const ONGOING_FIRST_PARAM = "ongoing_first";

const TRUE_VALUES = new Set(["true", "1", "on", "yes"]);
const FALSE_VALUES = new Set(["false", "0", "off", "no"]);

/** A boolean URL parameter: `true`/`1` or `false`/`0`, else `fallback` (absent or unknown). */
export const parseUrlFlag = (value: string | null, fallback: boolean): boolean => {
  const normalized = value?.trim().toLowerCase() ?? "";
  if (TRUE_VALUES.has(normalized)) return true;
  if (FALSE_VALUES.has(normalized)) return false;
  return fallback;
};

export type DisplayFlags = { spoiler: boolean; ongoingFirst: boolean };

/**
 * Tracks the "ongoing first" setting between runs of a list page's sync effect and answers what
 * the URL should carry. Returns `null` when the URL already matches.
 */
export const createDisplayFlagSync = () => {
  let lastOngoingSetting: boolean | undefined;
  return (input: {
    /** The address names `ongoing_first` explicitly. */
    explicitOngoingFirst: boolean;
    /** The flags the current URL parsed to. */
    query: DisplayFlags;
    setting: DisplayFlags;
  }): DisplayFlags | null => {
    const settingChanged =
      lastOngoingSetting !== undefined && lastOngoingSetting !== input.setting.ongoingFirst;
    lastOngoingSetting = input.setting.ongoingFirst;
    const ongoingFirst =
      input.explicitOngoingFirst && !settingChanged
        ? input.query.ongoingFirst
        : input.setting.ongoingFirst;
    const spoiler = input.setting.spoiler;
    if (input.query.spoiler === spoiler && input.query.ongoingFirst === ongoingFirst) return null;
    return { spoiler, ongoingFirst };
  };
};

/**
 * Keeps an explicit `ongoing_first` in a list URL the page builds (a filter or sort change), so
 * the value the address named survives even when it equals the default the serializer leaves
 * out.
 */
export const keepExplicitOngoingFirst = (
  params: URLSearchParams,
  current: { has(name: string): boolean },
  ongoingFirst: boolean
): URLSearchParams => {
  if (current.has(ONGOING_FIRST_PARAM) && !params.has(ONGOING_FIRST_PARAM)) {
    params.set(ONGOING_FIRST_PARAM, String(ongoingFirst));
  }
  return params;
};
