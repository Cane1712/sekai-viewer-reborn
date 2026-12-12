<script lang="ts">
  import { browser } from "$app/env";
  import { goto } from "$app/navigation";
  import Icon from "@iconify/svelte";
  import AssetImage from "@platform/ui-shell/asset-image";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import { getMusicAssetRegion, getMusicJacketAssetURL } from "#lib/event-assets.js";
  import { createI18nTranslator, getLocalI18nMessages } from "#lib/i18n/runtime.js";
  import type { PageProps } from "./$types";
  import TargetPlanPanel from "./TargetPlanPanel.svelte";

  type PageData = PageProps["data"];
  type SourceId = NonNullable<PageData["source"]>["id"];
  type Region = NonNullable<PageData["inputs"]["region"]>;
  type ModeId = "jp-solo" | "auto";
  type Metric = PageData["metric"];
  type MusicRecommendation = PageData["items"][number];

  const DEFAULT_INPUTS = {
    deckPower: "",
    deckBonus: "0",
    boostMultiplier: "1"
  };
  const FIELD_DETAIL_REASON_CODES = new Set(["invalid-schema", "incomplete-data", "mixed-data"]);
  const MODES = [
    { id: "jp-solo", labelKey: "musicRecommender.jpSolo", enabled: true },
    { id: "auto", labelKey: "musicRecommender.modeAuto", enabled: true },
    { id: "multi", labelKey: "musicRecommender.modeMulti", enabled: false },
    { id: "challenge", labelKey: "musicRecommender.modeChallenge", enabled: false },
    { id: "cheerful-carnival", labelKey: "musicRecommender.modeCheerfulCarnival", enabled: false }
  ] as const;
  const REGIONS = [
    { id: "jp", labelKey: "region.jp" },
    { id: "tw", labelKey: "region.tw" },
    { id: "en", labelKey: "region.en" },
    { id: "kr", labelKey: "region.kr" }
  ] as const;
  const RECOMMENDATION_LIMIT = 10;
  const METRIC_COLUMNS = ["score", "eventPoints"] as const;

  let { data }: PageProps = $props();
  const fallbackMessages = getLocalI18nMessages(["common", "music-recommender"]);
  let messages = $state(fallbackMessages);
  let source = $state<SourceId>(getInitialSource());
  let region = $state<Region>(getInitialRegion());
  let mode = $state<ModeId>(getInitialMode());
  let metric = $state<Metric>(getInitialMetric());
  let deckPower = $state(getInitialInput("deckPower"));
  let deckBonus = $state(getInitialInput("deckBonus"));
  let boostMultiplier = $state(getInitialInput("boostMultiplier"));
  let skillRates = $state(getInitialSkillRates());
  let noSkill = $state(getInitialNoSkill());
  let isSubmitting = $state(false);
  let hasSubmittedInvalidForm = $state(false);
  let hasTouchedDeckPower = $state(false);
  const translate = $derived(createI18nTranslator(data.uiLocale, messages));

  function translateInterpolated(
    key: string,
    replacements: Record<string, string | number>
  ): string {
    return Object.entries(replacements).reduce(
      (message, [name, value]) => message.replaceAll(`{${name}}`, String(value)),
      translate(key)
    );
  }

  function inputValue(value: number | string | null | undefined, fallback: string): string {
    return value === null || value === undefined ? fallback : String(value);
  }

  function getInitialSource(): SourceId {
    return data.source?.id ?? data.inputs.source ?? "sekai-best";
  }

  function getInitialMode(): ModeId {
    return data.inputs.mode === "auto" ? "auto" : "jp-solo";
  }

  function getInitialRegion(): Region {
    return data.inputs.region ?? "jp";
  }

  function getInitialMetric(): Metric {
    return data.metric;
  }

  function getInitialInput(name: keyof typeof DEFAULT_INPUTS): string {
    return inputValue(data.inputs[name], DEFAULT_INPUTS[name]);
  }

  function getInitialSkillRates(): string[] {
    return Array.from({ length: 6 }, (_, index) =>
      inputValue(data.inputs.skillRates?.[index], "0")
    );
  }

  function getInitialNoSkill(): boolean {
    return data.inputs.noSkill === true;
  }

  function readText(event: Event): string {
    return event.currentTarget instanceof HTMLInputElement ? event.currentTarget.value : "";
  }

  function parseFinite(value: string): number | null {
    const parsed = Number(value.trim());
    return value.trim() !== "" && Number.isFinite(parsed) ? parsed : null;
  }

  function validateInput(
    value: string,
    kind: "nonNegative" | "positive" | "positiveInteger" | "skill"
  ): string | null {
    const parsed = parseFinite(value);
    if (parsed === null) return "musicRecommender.inputRequired";
    if (kind === "positive" && (!Number.isSafeInteger(parsed) || parsed <= 0))
      return "musicRecommender.deckPowerInvalid";
    if (kind === "positiveInteger" && (!Number.isSafeInteger(parsed) || parsed <= 0))
      return "musicRecommender.boostInvalid";
    if (kind === "skill" && parsed < 0) return "musicRecommender.skillRateInvalid";
    if (kind === "nonNegative" && parsed < 0) return "musicRecommender.inputRequired";
    return null;
  }

  const inputErrors = $derived({
    deckPower: validateInput(deckPower, "positive"),
    deckBonus: validateInput(deckBonus, "nonNegative"),
    boostMultiplier: validateInput(boostMultiplier, "positiveInteger"),
    skillRates: noSkill
      ? skillRates.map(() => null)
      : skillRates.map((value) => validateInput(value, "skill"))
  });
  const shouldShowInitialDeckPowerError = $derived(
    data.inputs.deckPower !== null ||
      data.invalidFields.includes("deckPower") ||
      data.missingFields.some((field) => field !== "deckPower")
  );
  const deckPowerError = $derived(
    deckPower === "" &&
      !hasTouchedDeckPower &&
      !hasSubmittedInvalidForm &&
      !shouldShowInitialDeckPowerError
      ? null
      : inputErrors.deckPower
  );
  const hasInvalidInputs = $derived(
    Boolean(
      deckPowerError ||
      inputErrors.deckBonus ||
      inputErrors.boostMultiplier ||
      inputErrors.skillRates.some(Boolean)
    )
  );
  const results = $derived(data.items);
  const recommendedResults = $derived(results.slice(0, RECOMMENDATION_LIMIT));
  const sourceLabel = $derived(
    data.source === null
      ? translate("musicRecommender.sourceUnavailable")
      : translate(
          data.source.id === "moesekai"
            ? "musicRecommender.sourceMoesekai"
            : "musicRecommender.sourceSelfHosted"
        )
  );
  const formulaVersion = $derived(data.formulaVersion);
  const sourceHash = $derived(data.sourceHash ?? data.provenance?.contentHash ?? null);
  const sourceLastModifiedAt = $derived(data.provenance?.lastModifiedAt ?? null);
  const shouldShowFieldDetails = $derived(
    data.status === "unavailable" &&
      data.reasonCode !== null &&
      FIELD_DETAIL_REASON_CODES.has(data.reasonCode) &&
      (data.missingFields.length > 0 || data.invalidFields.length > 0)
  );

  function getUnavailableMessageKey(reasonCode: string | null): string {
    switch (reasonCode) {
      case "invalid-source":
        return "musicRecommender.invalidSource";
      case "fetch-failed":
        return "musicRecommender.fetchError";
      case "http-error":
        return "musicRecommender.httpError";
      case "invalid-json":
        return "musicRecommender.invalidJson";
      case "invalid-schema":
        return "musicRecommender.invalidSchema";
      case "incomplete-data":
        return "musicRecommender.incompleteData";
      case "mixed-data":
        return "musicRecommender.mixedData";
      case "missing-inputs":
        return "musicRecommender.missingInputs";
      case "invalid-inputs":
        return "musicRecommender.invalidInputs";
      case "unsupported-region":
        return "musicRecommender.unsupportedRegion";
      case "region-data-unavailable":
        return "musicRecommender.regionDataUnavailable";
      case "unsupported-mode":
        return "musicRecommender.unsupportedMode";
      default:
        return "musicRecommender.unavailable";
    }
  }

  $effect(() => {
    void Promise.resolve(data.i18nMessages).then((next) => {
      messages = { ...fallbackMessages, ...next };
    });
  });

  function sourceChanged(event: Event): void {
    if (!(event.currentTarget instanceof HTMLSelectElement)) return;
    const next = event.currentTarget.value;
    if (next !== "sekai-best" && next !== "moesekai") return;
    source = next;
    void reloadWithQuery({ source: next });
  }

  const hasValidDeckInputs = $derived(
    !inputErrors.deckPower &&
      !inputErrors.deckBonus &&
      !inputErrors.boostMultiplier &&
      !inputErrors.skillRates.some(Boolean)
  );

  /** Recalculates at once when there is something to calculate; otherwise only remembers the mode. */
  function modeChanged(next: string): void {
    if ((next !== "jp-solo" && next !== "auto") || next === mode || isSubmitting) return;
    mode = next;
    if (hasValidDeckInputs) void reloadWithQuery(deckQuery());
    else if (data.status === "available") void reloadWithQuery({ mode: next });
  }

  /**
   * WAI-ARIA tabs with manual activation: arrow keys, Home, and End only move focus between the
   * enabled modes, because selecting one reloads the results. Enter, Space, and click select.
   */
  function modeKeydown(event: KeyboardEvent, index: number): void {
    const target = getTablistTargetIndex(
      event.key,
      index,
      MODES.map((entry) => entry.enabled)
    );
    if (target === null) return;
    event.preventDefault();
    document.getElementById(`music-mode-tab-${MODES[target].id}`)?.focus();
  }

  function regionChanged(event: Event): void {
    if (!(event.currentTarget instanceof HTMLSelectElement)) return;
    const value = event.currentTarget.value;
    const next = REGIONS.find((entry) => entry.id === value);
    if (next === undefined) return;
    region = next.id;
    void reloadWithQuery({ region: next.id });
  }

  async function reloadWithQuery(overrides: Record<string, string>): Promise<void> {
    if (!browser) return;
    const url = new URL(window.location.href);
    Object.entries(overrides).forEach(([key, value]) => url.searchParams.set(key, value));
    isSubmitting = true;
    try {
      await goto(`${url.pathname}?${url.searchParams.toString()}`, {
        invalidateAll: true,
        reset: false,
        replace: true
      });
    } finally {
      isSubmitting = false;
    }
  }

  function deckQuery(): Record<string, string> {
    return {
      source,
      region,
      metric,
      mode,
      deckPower,
      deckBonus,
      boostMultiplier,
      skillRates: noSkill ? "" : skillRates.join(","),
      noSkill: String(noSkill)
    };
  }

  function submitControls(event: SubmitEvent): void {
    event.preventDefault();
    hasTouchedDeckPower = true;
    hasSubmittedInvalidForm = hasInvalidInputs;
    if (hasInvalidInputs) return;
    hasSubmittedInvalidForm = false;
    void reloadWithQuery(deckQuery());
  }

  /** A plan is made for the deck as currently entered, so invalid deck settings block it. */
  function submitPlan(planParams: Record<string, string>): boolean {
    hasTouchedDeckPower = true;
    hasSubmittedInvalidForm = hasInvalidInputs;
    if (hasInvalidInputs) return false;
    hasSubmittedInvalidForm = false;
    void reloadWithQuery({ ...deckQuery(), ...planParams });
    return true;
  }

  function resetInputs(): void {
    deckPower = DEFAULT_INPUTS.deckPower;
    deckBonus = DEFAULT_INPUTS.deckBonus;
    boostMultiplier = DEFAULT_INPUTS.boostMultiplier;
    skillRates = Array.from({ length: 6 }, () => "0");
    noSkill = false;
    hasTouchedDeckPower = false;
    hasSubmittedInvalidForm = false;
  }

  function formatNumber(value: number | null): string {
    return value === null
      ? translate("shared.status.notAvailable")
      : new Intl.NumberFormat(data.uiLocale).format(value);
  }

  function formatDuration(value: number | null): string {
    if (value === null || value < 0) return translate("shared.status.notAvailable");
    const totalSeconds = Math.floor(value / 1_000);
    return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
  }

  function metricValue(result: MusicRecommendation): number {
    return metric === "score" ? result.score : result.eventPoints;
  }

  /** The bar under the ranking metric, relative to the best shown result. */
  function metricShare(result: MusicRecommendation): number {
    const best = recommendedResults.reduce((max, entry) => Math.max(max, metricValue(entry)), 0);
    return best > 0 ? Math.min(100, Math.max(0, (metricValue(result) / best) * 100)) : 0;
  }

  function songTitle(result: MusicRecommendation): string {
    return result.title ?? translateInterpolated("musicRecommender.songId", { id: result.musicId });
  }

  function songMeta(result: MusicRecommendation): string {
    const chart =
      result.level === null ? result.difficulty : `${result.difficulty} ${result.level}`;
    return [
      chart.toLocaleUpperCase(data.uiLocale),
      formatDuration(result.musicTime * 1_000),
      result.title === null
        ? null
        : translateInterpolated("musicRecommender.songId", { id: result.musicId })
    ]
      .filter((part) => part !== null)
      .join(" · ");
  }

  function jacketUrl(result: MusicRecommendation): string | null {
    return getMusicJacketAssetURL(
      result.jacketAssetBundleName,
      getMusicAssetRegion(data.inputs.region ?? "jp", result.availableRegions)
    );
  }
</script>

<svelte:head><title>{translate("musicRecommender.title")} | Sekai Tools</title></svelte:head>

<div class="music-recommender-page">
  <header>
    <h1 id="music-recommender-title" class="text-3xl font-extrabold tracking-tight">
      {translate("musicRecommender.title")}
    </h1>
    <p class="mt-1 max-w-prose text-(--archive-text-muted)">
      {translate("musicRecommender.description")}
    </p>
  </header>

  <div class="mode-tabs" role="tablist" aria-label={translate("musicRecommender.mode")}>
    {#each MODES as entry, index (entry.id)}
      <button
        id={`music-mode-tab-${entry.id}`}
        type="button"
        role="tab"
        class="mode-tab"
        class:mode-tab-active={entry.id === mode}
        aria-selected={entry.id === mode}
        aria-controls="music-recommender-panel"
        tabindex={entry.id === mode ? 0 : -1}
        disabled={!entry.enabled}
        onclick={() => modeChanged(entry.id)}
        onkeydown={(event) => modeKeydown(event, index)}
      >
        {translate(entry.labelKey)}
        {#if !entry.enabled}<span class="mode-unavailable"
            >· {translate("musicRecommender.unsupported")}</span
          >{/if}
      </button>
    {/each}
  </div>

  <div
    id="music-recommender-panel"
    class="workbench-grid"
    role="tabpanel"
    aria-labelledby={`music-mode-tab-${mode}`}
  >
    <section class="control-panel tools-panel rounded-box" aria-labelledby="controls-heading">
      <h2 id="controls-heading" class="sr-only">{translate("musicRecommender.controls")}</h2>
      <p class="text-sm text-(--archive-text-muted)">
        {translate("musicRecommender.controlsDescription")}
      </p>

      <form class="controls-form" onsubmit={submitControls} novalidate>
        <h3 class="group-heading">{translate("musicRecommender.teamHeading")}</h3>
        <div class="input-grid">
          <label class="field">
            <span>{translate("musicRecommender.deckPower")}</span>
            <input
              class="input input-bordered min-h-11 w-full"
              class:input-error={Boolean(deckPowerError)}
              type="text"
              inputmode="numeric"
              min="1"
              step="1"
              placeholder={translate("musicRecommender.deckPowerPlaceholder")}
              value={deckPower}
              oninput={(event) => {
                hasTouchedDeckPower = true;
                deckPower = readText(event);
              }}
              aria-invalid={Boolean(deckPowerError)}
            />
            {#if deckPowerError}<small class="field-error" role="alert"
                >{translate(deckPowerError)}</small
              >{/if}
          </label>
          <label class="field">
            <span>{translate("musicRecommender.deckBonus")}</span>
            <input
              class="input input-bordered min-h-11 w-full"
              class:input-error={Boolean(inputErrors.deckBonus)}
              type="text"
              inputmode="decimal"
              value={deckBonus}
              oninput={(event) => (deckBonus = readText(event))}
              aria-invalid={Boolean(inputErrors.deckBonus)}
              aria-describedby={inputErrors.deckBonus
                ? "deck-bonus-hint deck-bonus-error"
                : "deck-bonus-hint"}
            />
            <small class="field-hint" id="deck-bonus-hint"
              >{translate("musicRecommender.deckBonusHint")}</small
            >
            {#if inputErrors.deckBonus}<small class="field-error" id="deck-bonus-error" role="alert"
                >{translate(inputErrors.deckBonus)}</small
              >{/if}
          </label>
          <label class="field">
            <span>{translate("musicRecommender.boostMultiplier")}</span>
            <input
              class="input input-bordered min-h-11 w-full"
              class:input-error={Boolean(inputErrors.boostMultiplier)}
              type="text"
              inputmode="decimal"
              value={boostMultiplier}
              oninput={(event) => (boostMultiplier = readText(event))}
              aria-invalid={Boolean(inputErrors.boostMultiplier)}
            />
            {#if inputErrors.boostMultiplier}<small class="field-error" role="alert"
                >{translate(inputErrors.boostMultiplier)}</small
              >{/if}
          </label>
        </div>

        <fieldset class="skill-fieldset">
          <legend class="group-heading">{translate("musicRecommender.skillRates")}</legend>
          <label class="no-skill-toggle">
            <input class="toggle toggle-primary" type="checkbox" bind:checked={noSkill} />
            <span
              ><strong>{translate("musicRecommender.noSkill")}</strong><small
                >{translate("musicRecommender.noSkillDescription")}</small
              ></span
            >
          </label>
          <div class="input-grid">
            {#each skillRates as rate, index (index)}
              <label class="field">
                <span
                  >{translateInterpolated("musicRecommender.skillRate", {
                    number: index + 1
                  })}</span
                >
                <input
                  class="input input-bordered min-h-11 w-full"
                  class:input-error={Boolean(inputErrors.skillRates[index])}
                  type="text"
                  inputmode="decimal"
                  value={rate}
                  disabled={noSkill}
                  oninput={(event) => (skillRates[index] = readText(event))}
                  aria-invalid={Boolean(inputErrors.skillRates[index])}
                />
                {#if inputErrors.skillRates[index]}<small class="field-error" role="alert"
                    >{translate(inputErrors.skillRates[index]!)}</small
                  >{/if}
              </label>
            {/each}
          </div>
        </fieldset>

        <h3 class="group-heading">{translate("musicRecommender.dataHeading")}</h3>
        <div class="input-grid">
          <div class="field">
            <label for="music-region">{translate("shared.game.region")}</label>
            <select
              id="music-region"
              class="select select-bordered min-h-11 w-full"
              value={region}
              onchange={regionChanged}
              disabled={isSubmitting}
            >
              {#each REGIONS as entry (entry.id)}
                <option value={entry.id}>{translate(entry.labelKey)}</option>
              {/each}
            </select>
          </div>
          <div class="field">
            <label for="music-source">{translate("musicRecommender.source")}</label>
            <select
              id="music-source"
              class="select select-bordered min-h-11 w-full"
              value={source}
              onchange={sourceChanged}
              disabled={isSubmitting}
            >
              <option value="sekai-best">{translate("musicRecommender.sourceSelfHosted")}</option>
              <option value="moesekai">{translate("musicRecommender.sourceMoesekai")}</option>
            </select>
          </div>
        </div>
        {#if region !== "jp"}
          <p class="field-hint">{translate("musicRecommender.regionNote")}</p>
        {/if}
        <p class="field-hint">{translate("musicRecommender.sourceSwitchHint")}</p>

        <div class="grid gap-2">
          <button class="btn btn-primary min-h-11 w-full" type="submit" disabled={isSubmitting}>
            <Icon icon="mdi:refresh" class="size-4" aria-hidden="true" />
            {translate("musicRecommender.recalculate")}
          </button>
          <button
            class="btn btn-ghost min-h-11 w-full"
            type="button"
            onclick={resetInputs}
            disabled={isSubmitting}
          >
            <Icon icon="mdi:restore" class="size-4" aria-hidden="true" />
            {translate("musicRecommender.reset")}
          </button>
        </div>
      </form>
    </section>

    <section class="results-panel" aria-labelledby="results-heading" aria-busy={isSubmitting}>
      <div class="results-heading">
        <div class="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="results-heading" class="text-xl font-bold">
            {translate("musicRecommender.results")}
          </h2>
          {#if !isSubmitting && data.status === "available" && results.length > 0}
            <p class="text-sm text-(--archive-text-muted) tabular-nums">
              {translateInterpolated("musicRecommender.resultCount", {
                shown: formatNumber(recommendedResults.length),
                total: formatNumber(results.length)
              })}
            </p>
          {/if}
        </div>
        <label class="metric-control">
          <span>{translate("musicRecommender.metric")}</span>
          <select
            class="select select-bordered min-h-11 w-full"
            bind:value={metric}
            onchange={() => void reloadWithQuery({ metric })}
            disabled={isSubmitting}
          >
            <option value="score">{translate("musicRecommender.scoreMetric")}</option>
            <option value="eventPoints">{translate("musicRecommender.eventPointsMetric")}</option>
          </select>
        </label>
      </div>

      {#if isSubmitting}
        <!-- The results table itself, header included, with placeholder rows. -->
        <p role="status" class="sr-only">{translate("musicRecommender.loading")}</p>
        <div class="results-table-wrap tools-panel rounded-box" aria-busy="true">
          <table class="results-table" aria-hidden="true">
            <thead>
              <tr>
                <th class="rank-heading">#</th>
                <th>{translate("musicRecommender.song")}</th>
                {#each METRIC_COLUMNS as column (column)}
                  <th class="numeric metric-heading" class:secondary-metric={metric !== column}
                    >{translate(
                      column === "score" ? "musicRecommender.score" : "musicRecommender.eventPoints"
                    )}</th
                  >
                {/each}
              </tr>
            </thead>
            <tbody>
              {#each Array.from({ length: 10 }, (_, row) => row) as row (row)}
                <tr>
                  <td class="rank-cell"><span class="skeleton mx-auto block size-4"></span></td>
                  <td>
                    <span class="song-cell">
                      <span class="skeleton song-jacket"></span>
                      <span class="grid min-w-0 flex-1 gap-2">
                        <span class="skeleton block h-4 w-2/3"></span>
                        <span class="skeleton block h-3 w-1/3"></span>
                      </span>
                    </span>
                  </td>
                  {#each METRIC_COLUMNS as column (column)}
                    <td class="numeric" class:secondary-metric={metric !== column}>
                      <span class="skeleton ms-auto block h-4 w-16"></span>
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else if data.status === "unavailable"}
        <div class="results-state results-message tools-panel rounded-box" role="alert">
          <Icon icon="mdi:file-alert-outline" class="size-7 text-error" aria-hidden="true" />
          <p>{translate(getUnavailableMessageKey(data.reasonCode))}</p>
          {#if data.reasonCode === "fetch-failed" || data.reasonCode === "http-error"}
            <small>{translate("musicRecommender.fetchErrorDescription")}</small>
          {/if}
          {#if shouldShowFieldDetails}
            {#if data.missingFields.length > 0}
              <small
                >{translate("musicRecommender.missingFields")}: {data.missingFields.join(
                  ", "
                )}</small
              >
            {/if}
            {#if data.invalidFields.length > 0}
              <small
                >{translate("musicRecommender.invalidFields")}: {data.invalidFields.join(
                  ", "
                )}</small
              >
            {/if}
          {/if}
        </div>
      {:else if hasInvalidInputs || hasSubmittedInvalidForm}
        <div class="results-state results-message tools-panel rounded-box" role="status">
          <Icon icon="mdi:alert-circle-outline" class="size-7 text-warning" aria-hidden="true" />
          <p>{translate("musicRecommender.incomplete")}</p>
        </div>
      {:else if results.length === 0}
        <div class="results-state results-message tools-panel rounded-box" role="status">
          <Icon icon="mdi:music-note-off-outline" class="size-7 text-primary" aria-hidden="true" />
          <p>{translate("musicRecommender.empty")}</p>
          <small>{translate("musicRecommender.emptyDescription")}</small>
        </div>
      {:else}
        <div class="results-table-wrap tools-panel rounded-box">
          <table class="results-table">
            <caption class="sr-only">{translate("musicRecommender.results")}</caption>
            <thead>
              <tr>
                <th scope="col" class="rank-heading"
                  ><span class="sr-only">{translate("musicRecommender.rank")}</span><span
                    aria-hidden="true">#</span
                  ></th
                >
                <th scope="col">{translate("musicRecommender.song")}</th>
                <th
                  scope="col"
                  class="numeric metric-heading"
                  class:secondary-metric={metric !== "score"}
                  aria-sort={metric === "score" ? "descending" : undefined}
                  >{translate("musicRecommender.score")}</th
                >
                <th
                  scope="col"
                  class="numeric metric-heading"
                  class:secondary-metric={metric !== "eventPoints"}
                  aria-sort={metric === "eventPoints" ? "descending" : undefined}
                  >{translate("musicRecommender.eventPoints")}</th
                >
              </tr>
            </thead>
            <tbody>
              {#each recommendedResults as result (`${result.musicId}-${result.difficulty}-${result.rank}`)}
                {@const jacket = jacketUrl(result)}
                <tr>
                  <td class="rank-cell" class:rank-cell-top={result.rank <= 3}>{result.rank}</td>
                  <th scope="row">
                    <span class="song-cell">
                      <span class="song-jacket tools-inset" aria-hidden="true">
                        {#if jacket}
                          <AssetImage
                            src={jacket}
                            alt=""
                            loadMode="visible"
                            imageClass="size-full object-cover"
                            buttonClass="block size-full overflow-hidden"
                          />
                        {:else}
                          <Icon icon="mdi:playlist-music-outline" class="size-5 opacity-60" />
                        {/if}
                      </span>
                      <span class="min-w-0">
                        <span class="song-title" title={songTitle(result)}>{songTitle(result)}</span
                        >
                        <span class="song-meta" title={songMeta(result)}>{songMeta(result)}</span>
                      </span>
                    </span>
                  </th>
                  {#each METRIC_COLUMNS as column (column)}
                    <td
                      class="numeric metric-cell"
                      class:secondary-metric={metric !== column}
                      class:result-value={metric === column}
                    >
                      {formatNumber(column === "score" ? result.score : result.eventPoints)}
                      {#if metric === column}
                        <span class="metric-bar" aria-hidden="true"
                          ><span style:inline-size={`${metricShare(result)}%`}></span></span
                        >
                      {/if}
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <p class="metadata-note">
          <Icon icon="mdi:information-outline" class="size-4" aria-hidden="true" />{translate(
            "musicRecommender.durationNotRanked"
          )}
        </p>
      {/if}
    </section>
  </div>

  <TargetPlanPanel
    plan={data.plan}
    {metric}
    {sourceLabel}
    {formulaVersion}
    busy={isSubmitting}
    {translate}
    {formatNumber}
    onSubmit={submitPlan}
  />

  <section class="provenance-panel tools-inset rounded-box" aria-labelledby="provenance-heading">
    <div class="provenance-heading">
      <Icon icon="mdi:shield-check-outline" class="size-5 text-primary" aria-hidden="true" />
      <h2 id="provenance-heading">{translate("musicRecommender.provenance")}</h2>
    </div>
    <dl class="provenance-grid">
      <div>
        <dt>{translate("musicRecommender.sourceSelected")}</dt>
        <dd>{sourceLabel}</dd>
      </div>
      <div>
        <dt>{translate("musicRecommender.formulaVersion")}</dt>
        <dd>{formulaVersion}</dd>
      </div>
      <div>
        <dt>{translate("musicRecommender.sourceHash")}</dt>
        <dd class="provenance-code">{sourceHash ?? translate("shared.status.notAvailable")}</dd>
      </div>
      <div>
        <dt>{translate("musicRecommender.lastModified")}</dt>
        <dd class="provenance-code">
          {sourceLastModifiedAt ?? translate("shared.status.notAvailable")}
        </dd>
      </div>
    </dl>
    {#if data.source}
      <a class="source-link" href={data.source.url} target="_blank" rel="noreferrer">
        {translate("musicRecommender.openSource")}<Icon
          icon="mdi:open-in-new"
          class="size-4"
          aria-hidden="true"
        />
      </a>
    {/if}
  </section>
</div>

<style>
  .music-recommender-page {
    display: grid;
    gap: 1.5rem;
    min-width: 0;
    min-height: 100%;
    padding-block: 0.5rem 2rem;
    overflow-x: clip;
  }

  /* daisyUI `tabs-border` look, as content-site's tablists, with 44px tabs that may wrap. */
  .mode-tabs {
    display: flex;
    gap: 0.25rem;
    overflow-x: auto;
    border-bottom: 1px solid var(--archive-border-subtle);
    scrollbar-width: none;
  }

  .mode-tab {
    display: inline-flex;
    flex: none;
    min-height: 2.75rem;
    align-items: center;
    gap: 0.35rem;
    margin-bottom: -1px;
    border-bottom: 2px solid transparent;
    padding-inline: 0.875rem;
    color: var(--archive-text-muted);
    font-size: 0.875rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .mode-tab-active {
    border-color: var(--archive-accent-on-surface);
    color: var(--archive-text-strong);
  }

  .mode-tab:disabled {
    cursor: not-allowed;
    opacity: 0.62;
  }

  .mode-unavailable {
    font-size: 0.75rem;
    font-weight: 500;
  }

  .workbench-grid {
    display: grid;
    gap: 1.5rem;
    min-width: 0;
    align-items: start;
  }

  .control-panel {
    display: grid;
    gap: 1rem;
    min-width: 0;
    padding: 1.25rem;
  }

  .controls-form {
    display: grid;
    gap: 1rem;
  }

  .group-heading {
    color: var(--archive-text-muted);
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .input-grid {
    display: grid;
    gap: 0.75rem;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .field {
    display: grid;
    align-content: start;
    gap: 0.35rem;
    min-width: 0;
  }

  .field > span,
  .field > label,
  .metric-control > span {
    font-size: 0.8rem;
    font-weight: 600;
  }

  .field-hint {
    color: var(--archive-text-muted);
    font-size: 0.75rem;
    line-height: 1.4;
  }

  .field-error {
    color: var(--color-error);
    font-size: 0.75rem;
    line-height: 1.4;
  }

  .skill-fieldset {
    display: grid;
    gap: 0.75rem;
    min-width: 0;
  }

  .skill-fieldset legend {
    margin-bottom: 0.75rem;
  }

  .no-skill-toggle {
    display: flex;
    min-height: 2.75rem;
    align-items: center;
    gap: 0.75rem;
  }

  .no-skill-toggle span {
    display: grid;
    gap: 0.125rem;
    font-size: 0.875rem;
  }

  .no-skill-toggle small {
    color: var(--archive-text-muted);
    font-size: 0.75rem;
    line-height: 1.4;
  }

  .results-panel {
    display: grid;
    gap: 0.75rem;
    min-width: 0;
  }

  .results-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    justify-content: space-between;
    gap: 0.75rem 1rem;
  }

  .metric-control {
    display: grid;
    gap: 0.35rem;
    min-width: min(100%, 15rem);
  }

  .results-state {
    display: grid;
    min-height: 19rem;
    align-content: start;
    gap: 0.25rem;
    padding: 0.5rem 1rem;
  }

  .results-message {
    place-content: center;
    justify-items: center;
    gap: 0.65rem;
    padding: 2rem;
    color: var(--archive-text-muted);
    text-align: center;
  }

  .results-message p {
    max-width: 32rem;
    color: var(--archive-text-default);
    font-weight: 700;
  }

  .results-message small {
    max-width: 34rem;
    line-height: 1.5;
  }

  .results-table-wrap {
    min-width: 0;
    overflow: hidden;
  }

  /* Fixed layout: the header widths hold, so a long title truncates instead of pushing the
     metric columns out of the clipped panel. */
  .results-table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    font-size: 0.875rem;
  }

  .results-table th,
  .results-table td {
    padding: 0.625rem 0.75rem;
    text-align: start;
    vertical-align: middle;
  }

  .results-table tbody tr + tr > * {
    border-top: 1px solid var(--archive-border-subtle);
  }

  .results-table thead th {
    background: var(--archive-surface-sunken);
    color: var(--archive-text-muted);
    font-size: 0.75rem;
    font-weight: 600;
  }

  .results-table .numeric {
    text-align: end;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .rank-heading,
  .rank-cell {
    width: 2.5rem;
    text-align: center !important;
  }

  .rank-cell {
    color: var(--archive-text-muted);
    font-weight: 800;
    font-variant-numeric: tabular-nums;
  }

  .rank-cell-top {
    color: var(--archive-accent-on-surface);
  }

  .song-cell {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 0.75rem;
  }

  .song-jacket {
    display: grid;
    flex: none;
    width: 2.75rem;
    height: 2.75rem;
    place-items: center;
    overflow: hidden;
    border-radius: var(--radius-field);
  }

  .song-title {
    display: block;
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .song-meta {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--archive-text-muted);
    font-size: 0.75rem;
    font-weight: 400;
  }

  .metric-heading {
    width: 9rem;
  }

  .result-value {
    font-weight: 700;
  }

  .metric-bar {
    display: block;
    height: 0.25rem;
    margin-top: 0.3rem;
    overflow: hidden;
    border-radius: 9999px;
    background: color-mix(in oklab, var(--color-base-content) 12%, transparent);
  }

  .metric-bar > span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--color-primary);
  }

  .metadata-note {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--archive-text-muted);
    font-size: 0.75rem;
  }

  .provenance-panel {
    display: grid;
    gap: 1rem;
    padding: 1rem 1.25rem;
  }

  .provenance-heading {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .provenance-heading h2 {
    font-size: 1.125rem;
    font-weight: 700;
  }

  .provenance-grid {
    display: grid;
    gap: 0.85rem;
    margin: 0;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .provenance-grid div {
    min-width: 0;
  }

  .provenance-grid dt {
    color: var(--archive-text-muted);
    font-size: 0.75rem;
    font-weight: 600;
  }

  .provenance-grid dd {
    margin-top: 0.25rem;
    overflow-wrap: anywhere;
    font-size: 0.8rem;
  }

  .provenance-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .source-link {
    display: inline-flex;
    min-height: 2.75rem;
    align-items: center;
    gap: 0.45rem;
    justify-self: start;
    color: var(--archive-accent-on-surface);
    font-size: 0.8rem;
    font-weight: 700;
    text-decoration: none;
  }

  /* From lg the form and the results sit side by side. */
  @media (min-width: 64rem) {
    .workbench-grid {
      grid-template-columns: minmax(18rem, 22rem) minmax(0, 1fr);
    }
  }

  /* Phones: one input per row, and only the ranking metric beside the song. */
  @media (max-width: 39.999rem) {
    .provenance-grid {
      grid-template-columns: 1fr;
    }

    .results-heading,
    .metric-control {
      width: 100%;
    }

    .results-table .secondary-metric {
      display: none;
    }

    .results-table th,
    .results-table td {
      padding-inline: 0.5rem;
    }

    .metric-heading {
      width: 7rem;
    }
  }
</style>
