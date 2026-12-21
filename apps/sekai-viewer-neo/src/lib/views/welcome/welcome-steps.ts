// The welcome sheet's steps, in order, and the keys of each step's question and line
// (packages/i18n-source/sekai-viewer-neo: `welcome.*` in common.json, the servers line is
// Settings' own note). The language comes first, so the rest is read in the visitor's own
// language; reminders come last, and only where the browser can still show notifications.

import type { NotificationState } from "#lib/reminders/permission.svelte.js";
import {
  characterIds,
  defaultThemeChoice,
  serializeThemeChoice,
  type CharacterId,
  type ThemeChoice
} from "#lib/theme/palette.js";

export const welcomeSteps = ["language", "servers", "oshi", "reminders"] as const;
export type WelcomeStep = (typeof welcomeSteps)[number];

export const welcomeStepKeys: Readonly<
  Record<WelcomeStep, { readonly question: string; readonly line: string | null }>
> = {
  language: { question: "welcome.language", line: null },
  servers: { question: "welcome.servers", line: "me.servers.note" },
  oshi: { question: "welcome.oshi", line: "welcome.oshiLine" },
  reminders: { question: "welcome.reminders", line: null }
};

/** The steps to walk: no reminders step where notifications are blocked or unsupported. */
export const welcomeStepsFor = (notifications: NotificationState): readonly WelcomeStep[] =>
  notifications === "default" || notifications === "granted"
    ? welcomeSteps
    : welcomeSteps.filter((step) => step !== "reminders");

/** "My oshi's color" starts on only while the theme is still the default one. */
export const oshiColorByDefault = (theme: ThemeChoice): boolean =>
  serializeThemeChoice(theme) === serializeThemeChoice(defaultThemeChoice);

/** The theme while the welcome sheet is open: the first oshi's color, or the theme it found. */
export const welcomeTheme = (
  oshi: readonly number[],
  found: ThemeChoice,
  useOshiColor: boolean
): ThemeChoice => {
  const first = oshi.find((id): id is CharacterId =>
    (characterIds as readonly number[]).includes(id)
  );
  return useOshiColor && first !== undefined ? { kind: "character", id: first } : found;
};
