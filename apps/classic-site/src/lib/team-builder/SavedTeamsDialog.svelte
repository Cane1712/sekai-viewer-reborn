<!-- The "Cloud" location needs a signed-in profile and stays disabled. -->
<script lang="ts">
  import { Dialog, RadioGroup, TextField } from "@platform/ui-classic";
  import CardThumb from "./CardThumb.svelte";
  import type { TeamBuilderData } from "./client.js";
  import type { TeamStorage } from "./storage.js";
  import type { SavedTeam, TeamBuilderIndex } from "./types.js";

  type Props = {
    open: boolean;
    mode: "save" | "load";
    storage: TeamStorage;
    data: TeamBuilderData;
    t: (key: string) => string;
    current: () => SavedTeam;
    onload: (entry: SavedTeam, index: TeamBuilderIndex | null) => void;
    onmessage: (message: string, variant: "success" | "error") => void;
    onclose: () => void;
  };

  let {
    open = $bindable(),
    mode,
    storage,
    data,
    t,
    current,
    onload,
    onmessage,
    onclose
  }: Props = $props();

  let teams = $state<SavedTeam[]>([]);
  let index = $state<TeamBuilderIndex | null>(null);
  let busy = $state(false);
  let renaming = $state<number | null>(null);
  let renameValue = $state("");
  let teamCode = $state("");

  $effect(() => {
    if (!open) return;
    void storage.load().then((list) => (teams = list));
    if (index === null)
      void data
        .index()
        .then((value) => (index = value))
        .catch(() => undefined);
  });

  const cardOf = (cardId: number) => index?.cards.find((card) => card.id === cardId) ?? null;
  const entryTitle = (entry: SavedTeam, position: number): string =>
    entry.name ?? `# ${position + 1}`;

  const run = async (
    action: () => Promise<SavedTeam[]>,
    success: string | null,
    failure: string
  ): Promise<boolean> => {
    busy = true;
    try {
      teams = await action();
      if (success) onmessage(success, "success");
      return true;
    } catch {
      onmessage(failure, "error");
      return false;
    } finally {
      busy = false;
    }
  };

  const saveFailed = $derived(t("teamBuilder.error.saveTeamFailed"));

  const startRename = (position: number): void => {
    renaming = position;
    renameValue = teams[position]?.name ?? "";
  };

  const finishRename = async (position: number): Promise<void> => {
    if (await run(() => storage.rename(position, renameValue), null, saveFailed)) renaming = null;
  };

  const exportTeams = async (): Promise<void> => {
    teamCode = await storage.exportText();
    try {
      await navigator.clipboard.writeText(teamCode);
      const copied = t("teamBuilder.teamTextCopied");
      onmessage(copied, "success");
    } catch {
      // The text stays in the field for copying by hand.
    }
  };

  const importTeams = async (): Promise<void> => {
    const succeeded = t("teamBuilder.saveTeamSucceed");
    const failed = t("teamBuilder.loadTeamError");
    if (await run(() => storage.importText(teamCode), succeeded, failed)) teamCode = "";
  };

  const capacityFull = $derived(storage.capacity !== null && teams.length >= storage.capacity);
</script>

{#snippet saveActions()}
  {#if busy}
    <span class="cv-circular-progress" style="width: 24px; height: 24px" role="status">
      <svg viewBox="22 22 44 44"
        ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
      >
    </span>
  {/if}
  <button
    type="button"
    class="cv-button cv-button--contained cv-button--primary"
    disabled={busy || capacityFull}
    onclick={() => void run(() => storage.save(current()), null, saveFailed)}
    >{t("teamBuilder.saveNewEntry")}</button
  >
{/snippet}

<Dialog
  bind:open
  {onclose}
  maxWidth="md"
  fullWidth
  actions={mode === "save" ? saveActions : undefined}
  title={t(
    mode === "save" ? "teamBuilder.saveTeamDialog.title" : "teamBuilder.loadTeamDialog.title"
  )}
>
  <p class="cv-dialog-content-text">
    {t(mode === "save" ? "teamBuilder.saveTeamDialog.desc" : "teamBuilder.loadTeamDialog.desc")}
  </p>
  {#if mode === "load"}<br />{/if}
  <RadioGroup
    label={t("teamBuilder.storageLocation.label")}
    name={`team-builder-storage-${mode}`}
    options={[
      { value: "local", label: t("teamBuilder.storageLocation.local") },
      { value: "cloud", label: t("teamBuilder.storageLocation.cloud"), disabled: true }
    ]}
    value={storage.location === "cloud" ? "cloud" : "local"}
    row
  />
  {#if storage.capacity !== null}
    <p class="cv-dialog-content-text">
      {t("teamBuilder.storageSpace")}: {teams.length} / {storage.capacity}
    </p>
  {/if}
  <ul class="flex flex-col gap-2" role="list">
    {#each teams as team, position (position)}
      <li class="cv-paper cv-paper--outlined p-2">
        <div class="grid grid-cols-12 items-center gap-2">
          <div class={["col-span-12", mode === "save" ? "md:col-span-2" : "md:col-span-3"]}>
            {#if renaming === position}
              <div class="flex flex-wrap items-center gap-2">
                <TextField
                  label={t("teamBuilder.teamName")}
                  bind:value={renameValue}
                  size="small"
                  maxlength={60}
                  onkeydown={(event) => {
                    if (event.key === "Enter") void finishRename(position);
                  }}
                />
                <button
                  type="button"
                  class="cv-button cv-button--small"
                  disabled={busy}
                  onclick={() => void finishRename(position)}>{t("teamBuilder.save")}</button
                >
              </div>
            {:else}
              <p class="cv-body1">{entryTitle(team, position)}</p>
              <button
                type="button"
                class="cv-button cv-button--small"
                onclick={() => startRename(position)}>{t("teamBuilder.rename")}</button
              >
            {/if}
          </div>
          <div class="col-span-12 md:col-span-6">
            <div class="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {#each team.teamCardsStates as state (state.cardId)}
                <CardThumb
                  card={cardOf(state.cardId)}
                  trained={state.trained}
                  alt={`#${state.cardId}`}
                />
              {/each}
            </div>
          </div>
          <div
            class={[
              "col-span-12 flex flex-wrap justify-end gap-2",
              mode === "save" ? "md:col-span-4" : "md:col-span-3"
            ]}
          >
            {#if mode === "save"}
              <button
                type="button"
                class="cv-button cv-button--outlined"
                disabled={busy}
                onclick={() =>
                  void run(
                    () => storage.replace(position, current()),
                    t("teamBuilder.saveTeamSucceed"),
                    saveFailed
                  )}>{t("teamBuilder.replace")}</button
              >
            {:else}
              <button
                type="button"
                class="cv-button cv-button--outlined"
                onclick={() => onload(team, index)}>{t("teamBuilder.load")}</button
              >
            {/if}
            <button
              type="button"
              class="cv-button cv-button--outlined cv-button--secondary"
              disabled={busy}
              onclick={() => void run(() => storage.remove(position), null, saveFailed)}
              >{t("teamBuilder.delete")}</button
            >
          </div>
        </div>
      </li>
    {/each}
  </ul>
  {#if teams.length === 0}
    <p class="cv-dialog-content-text">{t("teamBuilder.noTeams")}</p>
  {/if}
  {#if mode === "load"}
    <div class="flex flex-col gap-2 pt-4">
      <TextField
        label={t("teamBuilder.teamCode")}
        bind:value={teamCode}
        rows={4}
        fullWidth
        helperText={t("teamBuilder.teamCodeHint")}
      />
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="cv-button cv-button--outlined"
          disabled={busy || teamCode.trim() === ""}
          onclick={() => void importTeams()}>{t("teamBuilder.importTeams")}</button
        >
        <button
          type="button"
          class="cv-button cv-button--outlined"
          disabled={teams.length === 0}
          onclick={() => void exportTeams()}>{t("teamBuilder.exportTeams")}</button
        >
      </div>
    </div>
  {/if}
</Dialog>
