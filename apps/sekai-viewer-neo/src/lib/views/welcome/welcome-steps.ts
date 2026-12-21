// The welcome sheet's steps, in order, and the keys of each step's question and line
// (packages/i18n-source/sekai-viewer-neo: `welcome.*` in common.json, the servers line is
// Settings' own note). The language comes first, so
// the rest is read in the visitor's own language.

export const welcomeSteps = ["language", "servers", "oshi"] as const;
export type WelcomeStep = (typeof welcomeSteps)[number];

export const welcomeStepKeys: Readonly<
  Record<WelcomeStep, { readonly question: string; readonly line: string | null }>
> = {
  language: { question: "welcome.language", line: null },
  servers: { question: "welcome.servers", line: "me.servers.note" },
  oshi: { question: "welcome.oshi", line: "welcome.oshiLine" }
};
