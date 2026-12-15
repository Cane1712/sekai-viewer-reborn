// Extension point for a linked game profile. Without a sign-in backend none of its features is
// offered; the bonus formulas it needs are in `team-calc.ts`.

import type { TeamCardState } from "./types.js";

export interface SekaiProfileSource {
  /** Leader first; null when the profile has none. */
  loadCurrentTeam(): Promise<TeamCardState[] | null>;
  loadCardState(cardId: number): Promise<TeamCardState | null>;
  /** Area item, character rank and title bonus power for a team. */
  loadBonusPower(states: readonly TeamCardState[]): Promise<number>;
}
