<!-- The inputs are submitted as query parameters and the server computes the result. -->
<script lang="ts">
  import "#classic/icons/routes/event_calc.js";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { untrack } from "svelte";
  import Icon from "@iconify/svelte";
  import {
    Autocomplete,
    classicIcon,
    Pagination,
    RadioGroup,
    Select,
    TextField
  } from "@platform/ui-classic";
  import {
    EVENT_CALC_CUSTOM_TYPES,
    EVENT_CALC_DIFFICULTIES,
    type EventCalcCustomType,
    type EventCalcDifficulty,
    type EventCalcEventMode,
    type EventCalcPlayMode,
    type EventCalcSongMode
  } from "#classic/event-calc/planner.js";
  import {
    buildEventCalcQuery,
    EVENT_CALC_MAX_BOOST,
    type EventCalcInputs
  } from "#classic/event-calc/query.js";
  import type { EventCalcSongResultRow } from "#classic/server/event-calc.js";
  import TeamBuilder from "#classic/team-builder/TeamBuilder.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import { pageContentTransText } from "#classic/content-translation.svelte.js";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { TeamBuilderData } from "#classic/team-builder/client.js";
  import { getEventBonusRate, TEAM_SIZE } from "#classic/team-builder/team-calc.js";
  import { TeamBuilderTeam } from "#classic/team-builder/team-state.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const interpolate = (key: string, values: Record<string, string | number>): string =>
    Object.entries(values).reduce(
      (message, [name, value]) => message.replace(`{${name}}`, String(value)),
      t(key)
    );

  const MAX_STEP = 4;
  const ROWS_PER_PAGE = 20;

  // Seeded from the submitted query (or the defaults) on each load.
  const initial = (): EventCalcInputs => untrack(() => data.inputs);
  let teamPower = $state<number | null>(initial().teamPower);
  let skills = $state<(number | null)[]>([...initial().skills]);
  let eventMode = $state<EventCalcEventMode>(initial().eventMode);
  let eventId = $state<string>(initial().eventId === null ? "" : String(initial().eventId));
  let customType = $state<EventCalcCustomType>(initial().customType);
  let boostCost = $state<number | null>(initial().boostCost);
  let eventBonusRate = $state<number | null>(initial().eventBonusRate);
  let playMode = $state<EventCalcPlayMode>(initial().playMode);
  let teamAvgPower = $state<number | null>(initial().teamAvgPower);
  let songMode = $state<EventCalcSongMode>(initial().songMode);
  let musicId = $state<string>(initial().musicId === null ? "" : String(initial().musicId));
  let difficulty = $state<EventCalcDifficulty>(initial().difficulty);
  let currentPoint = $state<number | null>(initial().currentPoint);
  let targetPoint = $state<number | null>(initial().targetPoint);
  let activeStep = $state(
    initial().teamPower > 0 && untrack(() => data.calculated) ? MAX_STEP - 1 : 0
  );
  let submitting = $state(false);

  // A built team replaces the manual skills (and, for an existing event, the manual bonus).
  // A new region (the app bar's menu changes `?region=`) starts a new team in that region.
  const team = $derived(new TeamBuilderTeam(new TeamBuilderData(data.region)));
  const teamSkills = $derived(
    Array.from({ length: TEAM_SIZE }, (_, index) => team.skillRates[index] ?? 0)
  );
  let currentEventId = $state<number | null>(null);
  $effect(() => {
    void Promise.resolve(data.options).then((options) => {
      currentEventId = options.currentEventId ?? options.events[0]?.id ?? null;
    });
  });
  const bonusEventId = $derived(eventId === "" ? currentEventId : Number(eventId));
  const wantsTeamBonus = $derived(team.size > 0 && eventMode === "existed");
  // When the event's bonuses cannot be loaded the field is typed by hand again.
  let teamBonusFailed = $state(false);
  const teamBonus = $derived(wantsTeamBonus && !teamBonusFailed);
  $effect(() => {
    if (!wantsTeamBonus || bonusEventId === null || !team.ready) return;
    const states = team.states.map((state) => ({ ...state }));
    const requested = bonusEventId;
    teamBonusFailed = false;
    void team.data
      .event(requested)
      .then((event) => {
        if (requested === bonusEventId)
          eventBonusRate = getEventBonusRate(states, team.lookup, event);
      })
      .catch(() => {
        if (requested === bonusEventId) teamBonusFailed = true;
      });
  });

  let sortField = $state<"eventPoint" | "eventPointPerHour" | "musicTime" | "level">("eventPoint");
  let sortDirection = $state<"asc" | "desc">("desc");
  let resultPage = $state(1);

  const number = (value: number | null | undefined, fallback = 0): number =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;

  const formatNumber = (value: number): string => new Intl.NumberFormat(text.locale).format(value);

  /** Uses Intl unit formats, so it needs no extra strings. */
  const formatDuration = (seconds: number): string => {
    const total = Math.round(seconds);
    const days = Math.floor(total / 86_400);
    const hours = Math.floor((total % 86_400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const unit = (value: number, name: "day" | "hour" | "minute" | "second") =>
      new Intl.NumberFormat(text.locale, {
        style: "unit",
        unit: name,
        unitDisplay: "short"
      }).format(value);
    const parts = [
      days > 0 ? unit(days, "day") : null,
      hours > 0 ? unit(hours, "hour") : null,
      minutes > 0 ? unit(minutes, "minute") : null
    ].filter((part): part is string => part !== null);
    return parts.length > 0 ? parts.join(" ") : unit(total % 60, "second");
  };

  const difficultyLabel = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

  const buildInputs = (): EventCalcInputs => ({
    teamPower: number(teamPower),
    skills: team.size > 0 ? teamSkills : skills.map((value) => number(value)),
    eventMode,
    eventId: eventId === "" ? null : Number(eventId),
    customType,
    boostCost: Math.min(EVENT_CALC_MAX_BOOST, Math.max(0, Math.trunc(number(boostCost)))),
    eventBonusRate: Math.max(0, number(eventBonusRate)),
    playMode,
    teamAvgPower: teamAvgPower === null ? null : number(teamAvgPower),
    songMode,
    musicId: musicId === "" ? null : Number(musicId),
    difficulty,
    currentPoint: number(currentPoint),
    targetPoint: number(targetPoint)
  });

  const calcResult = async (): Promise<void> => {
    submitting = true;
    try {
      const query = buildEventCalcQuery(buildInputs());
      const region = page.url.searchParams.get("region");
      if (region) query.set("region", region);
      await goto(`?${query}`, { reset: false });
      resultPage = 1;
      activeStep = MAX_STEP - 1;
    } finally {
      submitting = false;
    }
  };

  const steps = $derived([
    t("eventCalc.step.team"),
    t("eventCalc.step.eventData"),
    t("eventCalc.step.songSelect"),
    t("eventCalc.step.result")
  ]);

  const playModes = $derived<{ value: EventCalcPlayMode; label: string }[]>([
    { value: "solo", label: t("eventCalc.playMode.solo") },
    { value: "multi", label: t("eventCalc.playMode.multi") },
    { value: "challenge_live", label: t("eventCalc.playMode.challengeLive") }
  ]);

  const sortRows = (rows: readonly EventCalcSongResultRow[]): EventCalcSongResultRow[] => {
    const direction = sortDirection === "asc" ? 1 : -1;
    return [...rows].sort(
      (left, right) => (number(left[sortField]) - number(right[sortField])) * direction
    );
  };

  const toggleSort = (field: typeof sortField): void => {
    if (sortField === field) sortDirection = sortDirection === "asc" ? "desc" : "asc";
    else {
      sortField = field;
      sortDirection = "desc";
    }
    resultPage = 1;
  };

  const ariaSort = (field: typeof sortField): "ascending" | "descending" | "none" =>
    sortField === field ? (sortDirection === "asc" ? "ascending" : "descending") : "none";
</script>

{#snippet sortLabel(field: typeof sortField, label: string)}
  <button
    type="button"
    class={["cv-table-sort-label", sortField === field && "cv-table-sort-label--active"]}
    onclick={() => toggleSort(field)}
  >
    {label}
    <Icon
      icon="mdi:arrow-up"
      class={sortField === field && sortDirection === "desc"
        ? "cv-table-sort-label__icon cv-table-sort-label__icon--desc"
        : "cv-table-sort-label__icon"}
      aria-hidden="true"
    />
  </button>
{/snippet}

{#snippet stepButtons(nextDisabled: boolean)}
  <div class="flex gap-2 pt-4">
    <button
      type="button"
      class="cv-button"
      disabled={activeStep === 0}
      onclick={() => (activeStep -= 1)}>{t("shared.shell.back")}</button
    >
    {#if activeStep === MAX_STEP - 2}
      <button
        type="button"
        class="cv-button cv-button--contained cv-button--primary"
        disabled={submitting}
        onclick={() => void calcResult()}>{t("eventCalc.getResult")}</button
      >
    {:else}
      <button
        type="button"
        class="cv-button cv-button--contained cv-button--primary"
        disabled={nextDisabled}
        onclick={() => (activeStep += 1)}>{t("eventCalc.next")}</button
      >
    {/if}
  </div>
{/snippet}

<ClassicPage title={t("shared.nav.eventCalc")}>
  <div class="cv-alert cv-alert--warning" role="note">
    <span class="cv-alert__icon"><Icon icon={classicIcon("mdi:alert-outline")} /></span>
    <div class="cv-alert__message">{t("eventCalc.betaIndicator")}</div>
  </div>

  <div class="cv-container cv-container--lg event-calc-container">
    <ol class="cv-stepper" aria-label={t("shared.nav.eventCalc")}>
      {#each steps as label, index (index)}
        {@const state =
          index < activeStep ? "completed" : index === activeStep ? "active" : "pending"}
        <li class="cv-step" data-state={state}>
          <div class="cv-step__label" aria-current={state === "active" ? "step" : undefined}>
            <span class="cv-step__icon" aria-hidden="true">
              {#if state === "completed"}
                <Icon icon={classicIcon("mdi:check")} />
              {:else}
                {index + 1}
              {/if}
            </span>
            <span class="cv-step__text">{label}</span>
          </div>
          <div class="cv-step__content">
            {#if state === "active"}
              {#if index === 0}
                <p class="cv-body1 cv-gutter-bottom">{t("teamBuilder.buildTeamDesc")}</p>
                <TeamBuilder {team} bind:power={teamPower} uiLocale={text.locale} {t} />
                {#if team.size === 0}
                  <p class="cv-body2 cv-text-secondary pt-4">{t("eventCalc.team.desc")}</p>
                  <div class="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
                    <TextField
                      label={t("eventCalc.team.teamPower")}
                      type="number"
                      min="0"
                      bind:value={teamPower}
                      fullWidth
                    />
                  </div>
                {/if}
                <div class="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-5">
                  {#each skills as _, skillIndex (skillIndex)}
                    {@const label =
                      skillIndex === 0
                        ? t("eventCalc.team.leaderSkill")
                        : interpolate("eventCalc.team.memberSkill", { index: skillIndex + 1 })}
                    {#if team.size > 0}
                      <TextField
                        {label}
                        type="number"
                        value={teamSkills[skillIndex]}
                        disabled
                        helperText={skillIndex === 0 ? t("teamBuilder.fromTeam") : undefined}
                        fullWidth
                      />
                    {:else}
                      <TextField
                        {label}
                        type="number"
                        min="0"
                        max="1000"
                        bind:value={skills[skillIndex]}
                        fullWidth
                      />
                    {/if}
                  {/each}
                </div>
                {@render stepButtons(!(number(teamPower) > 0))}
              {:else if index === 1}
                <div class="flex flex-col gap-4">
                  <RadioGroup
                    label={t("shared.nav.event")}
                    name="event-calc-event-mode"
                    options={[
                      { value: "existed", label: t("eventCalc.eventMode.existed") },
                      { value: "custom", label: t("eventCalc.eventMode.custom") }
                    ]}
                    value={eventMode}
                    onchange={(value) => (eventMode = value)}
                    row
                  />
                  {#if eventMode === "existed"}
                    {#await data.options}
                      <div class="cv-skeleton cv-skeleton--rounded h-14 w-full max-w-sm"></div>
                    {:then options}
                      {#if options.events.length > 0}
                        <div class="w-full md:w-1/3 lg:w-1/4">
                          <Autocomplete
                            label={t("shared.nav.event")}
                            value={eventId === ""
                              ? String(options.currentEventId ?? options.events[0]?.id ?? "")
                              : eventId}
                            options={options.events.map((event) => ({
                              value: String(event.id),
                              label: pageContentTransText(`event_name:${event.id}`, event.name)
                            }))}
                            onchange={(value) => {
                              if (value !== null) eventId = value;
                            }}
                            fullWidth
                          />
                        </div>
                      {:else}
                        <p class="cv-alert cv-alert--error" role="alert">
                          <span class="cv-alert__message">{t("eventCalc.error.options")}</span>
                        </p>
                      {/if}
                    {/await}
                  {:else}
                    <div class="w-full md:w-1/3 lg:w-1/4">
                      <Select
                        variant="standard"
                        label={t("eventCalc.type")}
                        value={customType}
                        options={EVENT_CALC_CUSTOM_TYPES.map((type) => ({
                          value: type,
                          label: t(
                            type === "marathon"
                              ? "shared.game.eventType.marathon"
                              : "shared.game.eventType.cheerfulCarnival"
                          )
                        }))}
                        onchange={(value) => (customType = value as EventCalcCustomType)}
                        fullWidth
                      />
                    </div>
                  {/if}
                  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <TextField
                      label={t("eventCalc.gameData.energyDrink")}
                      type="number"
                      min="0"
                      max={String(EVENT_CALC_MAX_BOOST)}
                      bind:value={boostCost}
                      fullWidth
                    />
                    <TextField
                      label={t("eventCalc.gameData.eventBonusRate")}
                      type="number"
                      min="0"
                      bind:value={eventBonusRate}
                      disabled={teamBonus}
                      helperText={teamBonus
                        ? t("teamBuilder.fromTeam")
                        : wantsTeamBonus
                          ? t("teamBuilder.error.eventBonus")
                          : undefined}
                      fullWidth
                    />
                  </div>
                  <RadioGroup
                    label={t("eventCalc.mode")}
                    name="event-calc-play-mode"
                    options={playModes}
                    value={playMode}
                    onchange={(value) => (playMode = value)}
                    row
                  />
                  {#if playMode === "multi"}
                    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <TextField
                        label={t("eventCalc.gameData.teamAvgPower")}
                        type="number"
                        min="0"
                        value={teamAvgPower ?? teamPower}
                        oninput={(event) => {
                          const value = event.currentTarget.valueAsNumber;
                          teamAvgPower = Number.isFinite(value) ? value : null;
                        }}
                        fullWidth
                      />
                    </div>
                  {/if}
                </div>
                {@render stepButtons(false)}
              {:else if index === 2}
                <div class="flex flex-col gap-4">
                  <RadioGroup
                    label={t("eventCalc.songMode.label")}
                    name="event-calc-song-mode"
                    options={[
                      { value: "all_songs", label: t("eventCalc.songMode.allSongs") },
                      { value: "only_one", label: t("eventCalc.songMode.onlyOne") }
                    ]}
                    value={songMode}
                    onchange={(value) => (songMode = value)}
                    row
                  />
                  {#if songMode === "only_one"}
                    <div class="grid gap-2 md:grid-cols-3 lg:grid-cols-4">
                      {#await data.options}
                        <div class="cv-skeleton cv-skeleton--rounded h-14 w-full"></div>
                      {:then options}
                        <Autocomplete
                          label={t("shared.nav.music")}
                          value={musicId === "" ? String(options.songs[0]?.id ?? "") : musicId}
                          options={options.songs.map((song) => ({
                            value: String(song.id),
                            label: pageContentTransText(`music_titles:${song.id}`, song.title)
                          }))}
                          onchange={(value) => {
                            if (value !== null) musicId = value;
                          }}
                          fullWidth
                        />
                      {/await}
                      <Autocomplete
                        label={t("shared.game.difficulty")}
                        value={difficulty}
                        options={EVENT_CALC_DIFFICULTIES.map((value) => ({
                          value,
                          label: difficultyLabel(value)
                        }))}
                        onchange={(value) => {
                          if (value !== null) difficulty = value as EventCalcDifficulty;
                        }}
                        fullWidth
                      />
                    </div>
                    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <TextField
                        label={t("eventCalc.gameData.currentPoint")}
                        type="number"
                        min="0"
                        bind:value={currentPoint}
                        fullWidth
                      />
                      <TextField
                        label={t("eventCalc.gameData.targetPoint")}
                        type="number"
                        min="0"
                        bind:value={targetPoint}
                        fullWidth
                      />
                    </div>
                  {/if}
                </div>
                {@render stepButtons(false)}
              {:else}
                <div class="cv-alert cv-alert--info my-2" role="note">
                  <span class="cv-alert__icon"
                    ><Icon icon={classicIcon("mdi:information-outline")} /></span
                  >
                  <div class="cv-alert__message">{t("eventCalc.assumption")}</div>
                </div>
                <button
                  type="button"
                  class="cv-button cv-button--contained"
                  onclick={() => (activeStep -= 1)}>{t("shared.shell.back")}</button
                >
                {#await data.result}
                  <div class="flex justify-center py-6" role="status">
                    <span class="cv-circular-progress">
                      <svg viewBox="22 22 44 44"
                        ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"
                        ></circle></svg
                      >
                    </span>
                    <span class="sr-only">{t("eventCalc.loading")}</span>
                  </div>
                {:then result}
                  {#if (result.status === "target" || result.status === "songs") && result.estimate}
                    <div class="cv-alert cv-alert--warning my-2" role="note">
                      <span class="cv-alert__icon"
                        ><Icon icon={classicIcon("mdi:alert-outline")} /></span
                      >
                      <div class="cv-alert__message">{t("eventCalc.estimate")}</div>
                    </div>
                  {/if}
                  {#if result.status === "unavailable"}
                    <div class="cv-alert cv-alert--error my-2" role="alert">
                      <div class="cv-alert__message">{t(`eventCalc.error.${result.reason}`)}</div>
                    </div>
                  {:else if result.status === "target"}
                    <div class="cv-container cv-container--md cv-container-content">
                      <div class="cv-paper cv-paper--outlined event-calc-summary">
                        <p class="cv-subtitle1 cv-bold px-4 py-2">
                          {pageContentTransText(`music_titles:${result.musicId}`, result.title)} ·
                          {difficultyLabel(result.difficulty)}
                        </p>
                        <hr class="cv-divider" />
                        {#each [[t("eventCalc.result.eventPointPerPlay"), formatNumber(result.eventPoint)], [t("eventCalc.result.playCount"), formatNumber(result.playCount)], [t("eventCalc.result.playTime"), formatDuration(result.playTimeSeconds)], [t("eventCalc.result.useBoost"), formatNumber(result.boostUsed)], [t("eventCalc.result.totalPoint"), formatNumber(result.totalPoint)]] as [label, value] (label)}
                          <div class="grid grid-cols-2 py-2 text-center">
                            <span class="cv-body1 cv-bold">{label}</span>
                            <span class="cv-body1">{value}</span>
                          </div>
                          <hr class="cv-divider" />
                        {/each}
                      </div>
                    </div>
                  {:else if result.status === "songs"}
                    {@const sorted = sortRows(result.rows)}
                    {@const pageCount = Math.max(1, Math.ceil(sorted.length / ROWS_PER_PAGE))}
                    <div
                      class="cv-container-content cv-table-container cv-paper cv-elevation-1 event-calc-table"
                    >
                      <table class="cv-table cv-table--small cv-table--hover">
                        <thead>
                          <tr>
                            <th scope="col">{t("eventCalc.result.musicName")}</th>
                            <th scope="col" aria-sort={ariaSort("level")}>
                              {@render sortLabel("level", t("shared.game.difficulty"))}
                            </th>
                            <th
                              scope="col"
                              class="cv-cell--center"
                              aria-sort={ariaSort("musicTime")}
                            >
                              {@render sortLabel("musicTime", t("eventCalc.actualPlaybackTime"))}
                            </th>
                            <th
                              scope="col"
                              class="cv-cell--center"
                              aria-sort={ariaSort("eventPoint")}
                            >
                              {@render sortLabel("eventPoint", t("eventCalc.result.label"))}
                            </th>
                            {#if playMode !== "challenge_live"}
                              <th
                                scope="col"
                                class="cv-cell--center"
                                aria-sort={ariaSort("eventPointPerHour")}
                              >
                                {@render sortLabel(
                                  "eventPointPerHour",
                                  t("eventCalc.result.perHour")
                                )}
                              </th>
                            {/if}
                          </tr>
                        </thead>
                        <tbody>
                          {#each sorted.slice((resultPage - 1) * ROWS_PER_PAGE, resultPage * ROWS_PER_PAGE) as row (`${row.musicId}:${row.difficulty}`)}
                            <tr>
                              <td
                                ><ContentTrans
                                  original={row.title}
                                  contentKey={`music_titles:${row.musicId}`}
                                /></td
                              >
                              <td>
                                <span
                                  class={`cv-chip cv-chip--small cv-chip-difficulty--${row.difficulty}`}
                                >
                                  <span class="cv-chip__label"
                                    >{row.level ?? difficultyLabel(row.difficulty)}</span
                                  >
                                </span>
                              </td>
                              <td class="cv-cell--center">{row.musicTime}</td>
                              <td class="cv-cell--center">{formatNumber(row.eventPoint)}</td>
                              {#if playMode !== "challenge_live"}
                                <td class="cv-cell--center"
                                  >{formatNumber(row.eventPointPerHour)}</td
                                >
                              {/if}
                            </tr>
                          {/each}
                        </tbody>
                      </table>
                    </div>
                    <div class="cv-table-pagination">
                      <p class="cv-table-pagination__label">
                        {interpolate("eventCalc.rowRange", {
                          from: formatNumber(
                            sorted.length === 0 ? 0 : (resultPage - 1) * ROWS_PER_PAGE + 1
                          ),
                          to: formatNumber(Math.min(resultPage * ROWS_PER_PAGE, sorted.length)),
                          count: formatNumber(sorted.length)
                        })}
                      </p>
                      {#if pageCount > 1}
                        <Pagination count={pageCount} bind:page={resultPage} size="small" />
                      {/if}
                    </div>
                  {:else}
                    <p class="cv-body2 cv-text-secondary py-4">{t("eventCalc.noResult")}</p>
                  {/if}
                {/await}
              {/if}
            {/if}
          </div>
        </li>
      {/each}
    </ol>
  </div>
</ClassicPage>

<style>
  .event-calc-container {
    margin-block: calc(var(--cv-spacing) * 2);
  }

  .event-calc-table {
    margin-top: calc(var(--cv-spacing) * 2);
    overflow-x: auto;
  }

  /* Headers stay on one line; the table scrolls sideways instead. */
  .event-calc-table th {
    white-space: nowrap;
  }

  .event-calc-table td:first-child {
    min-width: 12rem;
  }
</style>
