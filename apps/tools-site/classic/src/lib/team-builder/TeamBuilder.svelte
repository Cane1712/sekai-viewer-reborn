<script lang="ts">
  import type { Component } from "svelte";
  import { getSnackbars, Popover, Switch, TextField } from "@platform/ui-classic";
  import CardThumbMedium from "./CardThumbMedium.svelte";
  import type { SekaiProfileSource } from "./profile.js";
  import { browserLocalStorage, createLocalTeamStorage, type TeamStorage } from "./storage.js";
  import type { TeamBuilderTeam } from "./team-state.svelte.js";
  import type { SavedTeam, TeamBuilderIndex, TeamBuilderIndexCard } from "./types.js";

  type Props = {
    team: TeamBuilderTeam;
    /** Get Total Power writes it; the visitor may type over it. */
    power: number | null;
    uiLocale: string;
    t: (key: string) => string;
    /** The browser's localStorage when not given. */
    storage?: TeamStorage;
    /** A linked game profile; see `profile.ts`. */
    profile?: SekaiProfileSource;
  };

  let { team, power = $bindable(), uiLocale, t, storage, profile }: Props = $props();

  let snackbars: ReturnType<typeof getSnackbars> | null = null;
  try {
    snackbars = getSnackbars();
  } catch {
    snackbars = null;
  }
  const notify = (message: string, variant: "success" | "error"): void => {
    snackbars?.enqueue(message, { variant });
  };

  // The dialogs are loaded with their first use, so the tools pages paint without them.
  type DialogComponent = Component<Record<string, unknown>>;
  let FilterCardsDialog = $state<DialogComponent | null>(null);
  let SavedTeamsDialog = $state<DialogComponent | null>(null);
  let addOpen = $state(false);
  let savedOpen = $state(false);
  let savedMode = $state<"save" | "load">("save");
  let teamStorage = $state<TeamStorage | null>(null);

  const getStorage = (): TeamStorage => {
    teamStorage ??= storage ?? createLocalTeamStorage(browserLocalStorage());
    return teamStorage;
  };

  const openAdd = async (): Promise<void> => {
    FilterCardsDialog ??= (await import("./FilterCardsDialog.svelte"))
      .default as unknown as DialogComponent;
    addOpen = true;
  };

  const openSaved = async (mode: "save" | "load"): Promise<void> => {
    getStorage();
    SavedTeamsDialog ??= (await import("./SavedTeamsDialog.svelte"))
      .default as unknown as DialogComponent;
    savedMode = mode;
    savedOpen = true;
  };

  const selectCard = (card: TeamBuilderIndexCard): void => {
    const full = t("teamBuilder.cardMaxError");
    if (team.toggle(card) === "full") notify(full, "error");
  };

  const loadEntry = (entry: SavedTeam, index: TeamBuilderIndex | null): void => {
    power = team.load(entry, (cardId) => index?.cards.find((card) => card.id === cardId));
    savedOpen = false;
  };

  let editing = $state<number | null>(null);
  let anchor = $state<HTMLElement | null>(null);
  const editingState = $derived(editing === null ? null : (team.states[editing] ?? null));

  const openEditor = (event: MouseEvent, index: number): void => {
    anchor = event.currentTarget as HTMLElement;
    editing = index;
  };
  const closeEditor = (): void => {
    editing = null;
  };

  const numberField = (value: unknown, min: number, max?: number): number | null => {
    const parsed = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(parsed)) return null;
    const rounded = Math.trunc(parsed);
    return Math.max(min, max === undefined ? rounded : Math.min(max, rounded));
  };

  const setField = (key: "level" | "masterRank" | "skillLevel", value: unknown): void => {
    if (editing === null) return;
    const limits = { level: [1, undefined], masterRank: [0, 5], skillLevel: [1, 4] } as const;
    const next = numberField(value, limits[key][0], limits[key][1]);
    if (next !== null) team.update(editing, { [key]: next });
  };

  const getTotalPower = (): void => {
    const value = team.purePower();
    if (value >= 0) power = value;
  };

  const cardFor = (cardId: number): TeamBuilderIndexCard | null => team.lookup(cardId) ?? null;
</script>

<div class="flex flex-col gap-4 pt-2">
  <div class="flex flex-wrap gap-2">
    <button
      type="button"
      class="cv-button cv-button--contained cv-button--primary"
      disabled={team.size === 5}
      onclick={() => void openAdd()}>{t("teamBuilder.addCard")}</button
    >
    <button
      type="button"
      class="cv-button cv-button--contained cv-button--primary"
      disabled={team.size === 0}
      onclick={() => void openSaved("save")}>{t("teamBuilder.saveTeam")}</button
    >
    <button
      type="button"
      class="cv-button cv-button--contained cv-button--primary"
      onclick={() => void openSaved("load")}>{t("teamBuilder.loadTeam")}</button
    >
    <button
      type="button"
      class="cv-button cv-button--contained cv-button--secondary"
      disabled={team.size === 0}
      onclick={() => team.clear()}>{t("teamBuilder.clearTeam")}</button
    >
  </div>

  {#if team.size > 0}
    <ul class="-m-1 flex flex-wrap justify-center" role="list">
      {#each team.states as state, index (state.cardId)}
        <li class="w-1/3 p-1 md:w-1/6">
          <button
            type="button"
            class="team-builder-member"
            aria-haspopup="dialog"
            aria-label={`${index === 0 ? `${t("teamBuilder.leader")} · ` : ""}#${state.cardId} Lv.${state.level}`}
            onclick={(event) => openEditor(event, index)}
          >
            <CardThumbMedium
              card={cardFor(state.cardId)}
              trained={state.trained}
              level={state.level}
              masterRank={state.masterRank}
              alt={`#${state.cardId}`}
            />
          </button>
        </li>
      {/each}
    </ul>
    {#if team.loadError}
      <div class="cv-alert cv-alert--error" role="alert">
        <div class="cv-alert__message">{t("teamBuilder.error.data")}</div>
        <div class="cv-alert__action">
          <button type="button" class="cv-button cv-button--small" onclick={() => void team.retry()}
            >{t("shared.action.retry")}</button
          >
        </div>
      </div>
    {/if}
    <div class="flex flex-wrap items-center gap-2">
      <TextField label={t("teamBuilder.teamPower")} type="number" min="0" bind:value={power} />
      <button
        type="button"
        class="cv-button cv-button--contained cv-button--primary"
        disabled={!team.ready}
        onclick={getTotalPower}>{t("teamBuilder.calcTotalPower")}</button
      >
      <Switch label={t("teamBuilder.autoCalcBonus")} checked={false} disabled={!profile} />
    </div>
  {/if}
</div>

<Popover
  open={editingState !== null}
  {anchor}
  onclose={closeEditor}
  anchorOrigin={{ vertical: "top", horizontal: "center" }}
  transformOrigin={{ vertical: "bottom", horizontal: "center" }}
  ariaLabel={editingState ? `#${editingState.cardId}` : ""}
>
  {#if editingState !== null && editing !== null}
    {@const index = editing}
    <div class="flex w-[300px] max-w-full flex-col gap-2 p-4">
      <TextField
        label={t("teamBuilder.cardLevel")}
        type="number"
        min="1"
        value={editingState.level}
        oninput={(event) => setField("level", event.currentTarget.value)}
        fullWidth
      />
      <TextField
        label={t("teamBuilder.masterRank")}
        type="number"
        min="0"
        max="5"
        value={editingState.masterRank}
        oninput={(event) => setField("masterRank", event.currentTarget.value)}
        fullWidth
      />
      <TextField
        label={t("teamBuilder.skillLevel")}
        type="number"
        min="1"
        max="4"
        value={editingState.skillLevel}
        oninput={(event) => setField("skillLevel", event.currentTarget.value)}
        fullWidth
      />
      {#if editingState.trainable}
        <Switch
          label={t("teamBuilder.trained")}
          checked={editingState.trained}
          onchange={(checked) => team.update(index, { trained: checked })}
        />
      {/if}
      <Switch
        label={t("teamBuilder.sideStory1Unlocked")}
        checked={editingState.story1Unlock}
        onchange={(checked) => team.update(index, { story1Unlock: checked })}
      />
      <Switch
        label={t("teamBuilder.sideStory2Unlocked")}
        checked={editingState.story2Unlock}
        onchange={(checked) => team.update(index, { story2Unlock: checked })}
      />
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="cv-button cv-button--contained cv-button--secondary"
          onclick={() => {
            team.remove(index);
            closeEditor();
          }}>{t("teamBuilder.delete")}</button
        >
        {#if index > 0}
          <button
            type="button"
            class="cv-button cv-button--outlined"
            onclick={() => {
              team.setLeader(index);
              closeEditor();
            }}>{t("teamBuilder.setLeader")}</button
          >
        {/if}
      </div>
    </div>
  {/if}
</Popover>

{#if FilterCardsDialog}
  <FilterCardsDialog
    bind:open={addOpen}
    data={team.data}
    selectedIds={team.cardIds}
    {uiLocale}
    {t}
    onselect={selectCard}
    onclose={() => (addOpen = false)}
  />
{/if}

{#if SavedTeamsDialog && teamStorage}
  <SavedTeamsDialog
    bind:open={savedOpen}
    mode={savedMode}
    storage={teamStorage}
    data={team.data}
    {t}
    current={() => team.toEntry(Number(power) || 0)}
    onload={loadEntry}
    onmessage={notify}
    onclose={() => (savedOpen = false)}
  />
{/if}

<style>
  .team-builder-member {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: none;
    cursor: pointer;
  }

  .team-builder-member:focus-visible {
    outline: 2px solid var(--cv-primary);
    outline-offset: 2px;
  }
</style>
