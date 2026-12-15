import { TeamBuilderData } from "./client.js";
import {
  defaultCardState,
  getPureTeamPower,
  getTeamSkillRates,
  migrateSavedTeam,
  TEAM_SIZE
} from "./team-calc.js";
import type {
  SavedTeam,
  TeamBuilderCardDetail,
  TeamBuilderIndexCard,
  TeamCardState
} from "./types.js";

export type ToggleResult = "added" | "removed" | "full";

export class TeamBuilderTeam {
  /** Members, leader first. */
  states = $state<TeamCardState[]>([]);
  /** Filled in as it arrives. */
  details = $state.raw<Readonly<Record<number, TeamBuilderCardDetail>>>({});
  loadError = $state(false);
  readonly data: TeamBuilderData;

  constructor(data: TeamBuilderData) {
    this.data = data;
  }

  get size(): number {
    return this.states.length;
  }

  get cardIds(): number[] {
    return this.states.map((state) => state.cardId);
  }

  get ready(): boolean {
    return this.states.every((state) => Object.hasOwn(this.details, state.cardId));
  }

  lookup = (cardId: number): TeamBuilderCardDetail | undefined =>
    Object.hasOwn(this.details, cardId) ? this.details[cardId] : undefined;

  /** Members' score-up skills in percent, leader first. */
  get skillRates(): number[] {
    return getTeamSkillRates(this.states, this.lookup);
  }

  /** Without game profile bonuses; -1 until the data is here. */
  purePower(): number {
    return getPureTeamPower(this.states, this.lookup);
  }

  async #loadDetails(): Promise<void> {
    const ids = this.cardIds.filter((id) => !Object.hasOwn(this.details, id));
    if (ids.length === 0) return;
    try {
      await this.data.details(ids);
      const next = { ...this.details };
      for (const id of ids) {
        const detail = this.data.detail(id);
        if (detail) next[id] = detail;
      }
      this.details = next;
      this.loadError = ids.some((id) => !Object.hasOwn(next, id));
    } catch {
      this.loadError = true;
    }
  }

  /** A card already in the team is taken out; a sixth is refused. */
  toggle(card: TeamBuilderIndexCard, state?: TeamCardState): ToggleResult {
    const index = this.states.findIndex((item) => item.cardId === card.id);
    if (index >= 0) {
      this.remove(index);
      return "removed";
    }
    if (this.states.length >= TEAM_SIZE) return "full";
    this.states.push(state ?? defaultCardState(card));
    void this.#loadDetails();
    return "added";
  }

  update(index: number, patch: Partial<Omit<TeamCardState, "cardId">>): void {
    const current = this.states[index];
    if (current) this.states[index] = { ...current, ...patch };
  }

  remove(index: number): void {
    this.states.splice(index, 1);
  }

  /** Moves a member to the front, where the game puts the leader. */
  setLeader(index: number): void {
    if (index <= 0 || index >= this.states.length) return;
    const [leader] = this.states.splice(index, 1);
    this.states.unshift(leader);
  }

  clear(): void {
    this.states = [];
  }

  /** Returns the entry's saved power. */
  load(entry: SavedTeam, findCard: (cardId: number) => TeamBuilderIndexCard | undefined): number {
    const migrated = migrateSavedTeam(entry, (cardId) => findCard(cardId) ?? this.lookup(cardId));
    this.states = migrated.teamCardsStates.slice(0, TEAM_SIZE).map((state) => ({ ...state }));
    void this.#loadDetails();
    return migrated.teamTotalPower;
  }

  retry(): Promise<void> {
    return this.#loadDetails();
  }

  toEntry(teamTotalPower: number): SavedTeam {
    return {
      teamCards: this.cardIds,
      teamCardsStates: this.states.map((state) => ({ ...state })),
      teamTotalPower
    };
  }
}
