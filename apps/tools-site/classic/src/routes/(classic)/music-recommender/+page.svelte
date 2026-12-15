<!-- The server ranks once per team from the URL query; sorting and paging here only reorder
     that list. -->
<script lang="ts">
  import "#classic/icons/routes/music-recommender.js";
  import { browser } from "$app/env";
  import { goto, replaceState } from "$app/navigation";
  import Icon from "@iconify/svelte";
  import AssetImage from "@platform/ui-shell/asset-image";
  import {
    classicIcon,
    Pagination,
    RadioGroup,
    Select,
    Switch,
    TextField
  } from "@platform/ui-classic";
  import { getMusicAssetRegion, getMusicJacketAssetURL } from "#lib/event-assets.js";
  import { PUBLIC_CONTENT_SITE_BASE_URL } from "$app/env/public";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { JP_MULTI_FORMULA_VERSION } from "#classic/music-recommender/music-recommender.js";
  import { crossSiteHref } from "#classic/paths.js";
  import type { PageProps } from "./$types";
  import TargetPlanPanel from "./TargetPlanPanel.svelte";
  import { untrack } from "svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import { pageContentTransText } from "#classic/content-translation.svelte.js";
  import TeamBuilder from "#classic/team-builder/TeamBuilder.svelte";
  import { TeamBuilderData } from "#classic/team-builder/client.js";
  import { soloSkillSlots } from "#classic/team-builder/team-calc.js";
  import { TeamBuilderTeam } from "#classic/team-builder/team-state.svelte.js";

  type PageData = PageProps["data"];
  type SourceId = NonNullable<PageData["source"]>["id"];
  type Region = NonNullable<PageData["inputs"]["region"]>;
  type ModeId = "jp-solo" | "auto" | "multi";
  type Metric = PageData["metric"];
  type MusicRecommendation = PageData["items"][number];
  type SortField =
    "title" | "level" | "musicTime" | "noteCount" | "lowScore" | "score" | "eventPoints";

  const DEFAULT_INPUTS = {
    deckPower: "",
    deckBonus: "0",
    boostMultiplier: "1"
  };
  const FIELD_DETAIL_REASON_CODES = new Set(["invalid-schema", "incomplete-data", "mixed-data"]);
  const MODES = [
    { id: "jp-solo", labelKey: "musicRecommender.jpSolo", enabled: true },
    { id: "auto", labelKey: "musicRecommender.modeAuto", enabled: true },
    { id: "multi", labelKey: "musicRecommender.modeMulti", enabled: true },
    { id: "challenge", labelKey: "musicRecommender.modeChallenge", enabled: false },
    { id: "cheerful-carnival", labelKey: "musicRecommender.modeCheerfulCarnival", enabled: false }
  ] as const;
  const REGIONS = [
    { id: "jp", labelKey: "region.jp" },
    { id: "tw", labelKey: "region.tw" },
    { id: "en", labelKey: "region.en" },
    { id: "kr", labelKey: "region.kr" }
  ] as const;
  const ROWS_PER_PAGE = 20;
  const DIFFICULTY_ORDER = ["easy", "normal", "hard", "expert", "master", "append"];
  const STEP_TEAM = 0;
  const STEP_MODE = 1;
  const STEP_RESULT = 2;

  let { data }: PageProps = $props();
  const text = getClassicText();
  let source = $state<SourceId>(getInitialSource());
  // A region picked here holds until the data changes, as it does when the shell's region menu
  // navigates while the page stays mounted.
  let region = $derived<Region>(data.inputs.region ?? "jp");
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
  // A URL that already carries a team opens on the result.
  let activeStep = $state(getInitialStep());
  let searchTitle = $state("");
  let appliedSearch = $state("");
  const translate = $derived(text.t);

  // Card data is per region: another region starts a new team.
  const team = $derived(new TeamBuilderTeam(new TeamBuilderData(region)));
  $effect(() => {
    if (team.size > 0) skillRates = soloSkillSlots(team.skillRates).map(String);
  });
  const getBuilderPower = (): number | null => parseFinite(String(deckPower));
  const setBuilderPower = (next: number | null): void => {
    deckPower = next === null || next === undefined ? "" : String(next);
    hasTouchedDeckPower = true;
  };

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
    return data.inputs.mode === "auto" || data.inputs.mode === "multi"
      ? data.inputs.mode
      : "jp-solo";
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

  function getInitialStep(): number {
    // A bare URL reports "missing-inputs": that is the start of the flow, not a failed result.
    const failed = data.status === "unavailable" && data.reasonCode !== "missing-inputs";
    return data.inputs.deckPower !== null || failed ? STEP_RESULT : STEP_TEAM;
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
    deckPower: validateInput(String(deckPower), "positive"),
    deckBonus: validateInput(String(deckBonus), "nonNegative"),
    boostMultiplier: validateInput(String(boostMultiplier), "positiveInteger"),
    skillRates: noSkill
      ? skillRates.map(() => null)
      : skillRates.map((value) => validateInput(String(value), "skill"))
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
  const filteredResults = $derived(
    appliedSearch === ""
      ? results
      : results.filter((result) =>
          (result.title ?? "").toLocaleLowerCase().includes(appliedSearch.toLocaleLowerCase())
        )
  );
  // The default is the order the server already sent.
  let sortField = $state<SortField>(untrack(() => data.metric));
  let sortDirection = $state<"asc" | "desc">("desc");
  let resultPage = $state(1);
  const isMulti = $derived(data.inputs.mode === "multi");
  const titleCollator = $derived(new Intl.Collator(text.locale));
  const difficultyRank = (value: string): number => {
    const index = DIFFICULTY_ORDER.indexOf(value);
    return index === -1 ? DIFFICULTY_ORDER.length : index;
  };
  const compareBy = (
    field: SortField,
    left: MusicRecommendation,
    right: MusicRecommendation
  ): number => {
    if (field === "title") return titleCollator.compare(left.title ?? "", right.title ?? "");
    if (field === "level")
      return (
        (left.level ?? 0) - (right.level ?? 0) ||
        difficultyRank(left.difficulty) - difficultyRank(right.difficulty)
      );
    // A missing value sorts below every number in either direction's natural order.
    return (left[field] ?? -1) - (right[field] ?? -1);
  };
  // Sorted once per sort change or search; paging only slices this list.
  const sortedResults = $derived.by(() => {
    const field = sortField;
    const direction = sortDirection === "asc" ? 1 : -1;
    return filteredResults
      .map((result, index) => ({ result, index }))
      .sort(
        (left, right) =>
          compareBy(field, left.result, right.result) * direction ||
          rankOf(left.result) - rankOf(right.result) ||
          left.index - right.index
      )
      .map(({ result }) => result);
  });
  // "#" is the rank by the ranking metric. The server ranked by the metric in the URL; after the
  // metric is switched here, the other metric's ranks are worked out once with the server's
  // tie-breaks (the other metric, then song ID, then difficulty).
  const chartKey = (result: MusicRecommendation): string =>
    `${result.musicId}:${result.difficulty}`;
  const metricRanks = $derived.by(() => {
    if (metric === data.metric) return null;
    const primary = metric;
    const secondary = primary === "score" ? "eventPoints" : "score";
    const ranked = [...results].sort(
      (left, right) =>
        right[primary] - left[primary] ||
        right[secondary] - left[secondary] ||
        left.musicId - right.musicId ||
        difficultyRank(left.difficulty) - difficultyRank(right.difficulty)
    );
    return new Map(ranked.map((result, index) => [chartKey(result), index + 1]));
  });
  const rankOf = (result: MusicRecommendation): number =>
    metricRanks?.get(chartKey(result)) ?? result.rank;

  $effect(() => {
    void data.items;
    resultPage = 1;
  });
  const pageCount = $derived(Math.max(1, Math.ceil(sortedResults.length / ROWS_PER_PAGE)));
  const pageStart = $derived((Math.min(resultPage, pageCount) - 1) * ROWS_PER_PAGE);
  const pageResults = $derived(sortedResults.slice(pageStart, pageStart + ROWS_PER_PAGE));

  function toggleSort(field: SortField): void {
    if (sortField === field) sortDirection = sortDirection === "asc" ? "desc" : "asc";
    else {
      sortField = field;
      // Names read A to Z first; numbers biggest first, as the ranking does.
      sortDirection = field === "title" ? "asc" : "desc";
    }
    resultPage = 1;
  }

  const ariaSort = (field: SortField): "ascending" | "descending" | "none" =>
    sortField === field ? (sortDirection === "asc" ? "ascending" : "descending") : "none";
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
  const steps = $derived([
    translate("musicRecommender.classic.buildTeam"),
    translate("musicRecommender.classic.modeSelect"),
    translate("musicRecommender.classic.result")
  ]);
  const modeOptions = $derived(
    MODES.map((entry) => ({
      value: entry.id as string,
      label: entry.enabled
        ? translate(entry.labelKey)
        : `${translate(entry.labelKey)} · ${translate("musicRecommender.unsupported")}`,
      disabled: !entry.enabled || isSubmitting
    }))
  );
  const regionOptions = $derived(
    REGIONS.map((entry) => ({ value: entry.id as string, label: translate(entry.labelKey) }))
  );
  const sourceOptions = $derived([
    { value: "sekai-best", label: translate("musicRecommender.sourceSelfHosted") },
    { value: "moesekai", label: translate("musicRecommender.sourceMoesekai") }
  ]);
  const metricOptions = $derived([
    { value: "score", label: translate("musicRecommender.scoreMetric") },
    { value: "eventPoints", label: translate("musicRecommender.eventPointsMetric") }
  ]);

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

  function sourceChanged(next: string): void {
    if (next !== "sekai-best" && next !== "moesekai") return;
    source = next;
    if (activeStep === STEP_RESULT) void reloadWithQuery({ source: next });
  }

  function modeChanged(next: string): void {
    if (
      (next !== "jp-solo" && next !== "auto" && next !== "multi") ||
      next === mode ||
      isSubmitting
    )
      return;
    mode = next;
  }

  function regionChanged(next: string): void {
    const entry = REGIONS.find((candidate) => candidate.id === next);
    if (entry === undefined) return;
    region = entry.id;
    if (activeStep === STEP_RESULT) void reloadWithQuery({ region: entry.id });
  }

  function metricChanged(next: string): void {
    if (next !== "score" && next !== "eventPoints") return;
    metric = next;
    sortField = next;
    sortDirection = "desc";
    resultPage = 1;
    // The table re-sorts here without recalculating; only a target plan, which is planned on the
    // metric, needs the server again.
    if (data.plan.status !== "idle") {
      void reloadWithQuery({ metric: next });
      return;
    }
    if (!browser) return;
    const url = new URL(window.location.href);
    url.searchParams.set("metric", next);
    replaceState(`${url.pathname}?${url.searchParams.toString()}`, {});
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
      deckPower: String(deckPower),
      deckBonus: String(deckBonus),
      boostMultiplier: String(boostMultiplier),
      skillRates: noSkill ? "" : skillRates.join(","),
      noSkill: String(noSkill)
    };
  }

  function getResult(): void {
    hasTouchedDeckPower = true;
    hasSubmittedInvalidForm = hasInvalidInputs;
    if (hasInvalidInputs) {
      activeStep = STEP_TEAM;
      return;
    }
    hasSubmittedInvalidForm = false;
    activeStep = STEP_RESULT;
    void reloadWithQuery(deckQuery());
  }

  function nextFromTeam(): void {
    hasTouchedDeckPower = true;
    hasSubmittedInvalidForm = hasInvalidInputs;
    if (!hasInvalidInputs) activeStep = STEP_MODE;
  }

  /** A plan is made for the team as currently entered, so invalid team settings block it. */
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

  function filterBySongName(): void {
    appliedSearch = searchTitle.trim();
    resultPage = 1;
  }

  function formatNumber(value: number | null): string {
    return value === null
      ? translate("shared.status.notAvailable")
      : new Intl.NumberFormat(text.locale).format(value);
  }

  function songTitle(result: MusicRecommendation): string {
    return result.title ?? translateInterpolated("musicRecommender.songId", { id: result.musicId });
  }

  function songTitleText(result: MusicRecommendation): string {
    return result.title === null
      ? songTitle(result)
      : pageContentTransText(`music_titles:${result.musicId}`, result.title);
  }

  function formatDuration(value: number | null): string {
    if (value === null || value < 0) return translate("shared.status.notAvailable");
    const totalSeconds = Math.floor(value / 1_000);
    return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
  }

  function songMeta(result: MusicRecommendation): string {
    const chart =
      result.level === null ? result.difficulty : `${result.difficulty} ${result.level}`;
    return [
      chart.toLocaleUpperCase(text.locale),
      formatDuration(result.musicTime * 1_000),
      result.title === null
        ? null
        : translateInterpolated("musicRecommender.songId", { id: result.musicId })
    ]
      .filter((part) => part !== null)
      .join(" · ");
  }

  function musicHref(result: MusicRecommendation): string {
    return crossSiteHref(
      PUBLIC_CONTENT_SITE_BASE_URL,
      `/music/${data.inputs.region ?? "jp"}/${result.musicId}`
    );
  }

  const difficultyLabel = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

  function jacketUrl(result: MusicRecommendation): string | null {
    return getMusicJacketAssetURL(
      result.jacketAssetBundleName,
      getMusicAssetRegion(data.inputs.region ?? "jp", result.availableRegions)
    );
  }
</script>

{#snippet sortLabel(field: SortField, label: string)}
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

{#snippet stepButtons(onnext: () => void, isLastInput: boolean)}
  <div class="flex flex-wrap gap-2 pt-4">
    <button
      type="button"
      class="cv-button"
      disabled={activeStep === STEP_TEAM || isSubmitting}
      onclick={() => (activeStep -= 1)}>{translate("shared.shell.back")}</button
    >
    <button
      type="button"
      class="cv-button cv-button--contained cv-button--primary"
      disabled={isSubmitting}
      onclick={onnext}
      >{translate(
        isLastInput ? "musicRecommender.classic.getResult" : "musicRecommender.classic.next"
      )}</button
    >
  </div>
{/snippet}

<ClassicPage title={translate("shared.nav.musicRecommend")}>
  <div class="cv-alert cv-alert--warning music-recommend-beta" role="note">
    <span class="cv-alert__icon"><Icon icon={classicIcon("mdi:alert-outline")} /></span>
    <div class="cv-alert__message">{translate("musicRecommender.classic.betaIndicator")}</div>
  </div>

  <div>
    <ol class="cv-stepper" aria-label={translate("shared.nav.musicRecommend")}>
      {#each steps as label, index (index)}
        {@const state =
          index < activeStep ? "completed" : index === activeStep ? "active" : "pending"}
        <li class="cv-step" data-state={state} data-step={index}>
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
            {#if state === "active" && index === STEP_TEAM}
              <p class="cv-body1 cv-gutter-bottom">
                {translate("musicRecommender.classic.buildTeamDesc")}
              </p>
              <TeamBuilder
                {team}
                bind:power={getBuilderPower, setBuilderPower}
                uiLocale={text.locale}
                t={translate}
              />
              <div class="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
                <TextField
                  id="music-deck-power"
                  label={translate("musicRecommender.deckPower")}
                  bind:value={deckPower}
                  inputmode="numeric"
                  placeholder={translate("musicRecommender.deckPowerPlaceholder")}
                  fullWidth
                  error={Boolean(deckPowerError)}
                  helperText={deckPowerError ? translate(deckPowerError) : undefined}
                  oninput={() => (hasTouchedDeckPower = true)}
                />
                <TextField
                  id="music-deck-bonus"
                  label={translate("musicRecommender.deckBonus")}
                  bind:value={deckBonus}
                  inputmode="decimal"
                  fullWidth
                  error={Boolean(inputErrors.deckBonus)}
                  helperText={inputErrors.deckBonus
                    ? translate(inputErrors.deckBonus)
                    : translate("musicRecommender.deckBonusHint")}
                />
                <TextField
                  id="music-boost"
                  label={translate("musicRecommender.boostMultiplier")}
                  bind:value={boostMultiplier}
                  inputmode="decimal"
                  fullWidth
                  error={Boolean(inputErrors.boostMultiplier)}
                  helperText={inputErrors.boostMultiplier
                    ? translate(inputErrors.boostMultiplier)
                    : undefined}
                />
              </div>
              <fieldset class="cv-form-control music-recommend-skills">
                <legend class="cv-form-label">{translate("musicRecommender.skillRates")}</legend>
                <Switch
                  checked={noSkill}
                  label={translate("musicRecommender.noSkill")}
                  onchange={(checked) => (noSkill = checked)}
                />
                <p class="cv-caption cv-text-secondary">
                  {translate("musicRecommender.noSkillDescription")}
                </p>
                <div class="grid gap-4 pt-2 sm:grid-cols-3 lg:grid-cols-6">
                  {#each skillRates as _rate, index (index)}
                    <TextField
                      label={translateInterpolated("musicRecommender.skillRate", {
                        number: index + 1
                      })}
                      bind:value={skillRates[index]}
                      inputmode="decimal"
                      size="small"
                      fullWidth
                      disabled={noSkill || team.size > 0}
                      error={Boolean(inputErrors.skillRates[index])}
                      helperText={inputErrors.skillRates[index]
                        ? translate(inputErrors.skillRates[index]!)
                        : undefined}
                    />
                  {/each}
                </div>
              </fieldset>
              <div class="flex flex-wrap gap-2 pt-4">
                <button
                  type="button"
                  class="cv-button cv-button--contained cv-button--primary"
                  disabled={isSubmitting}
                  onclick={nextFromTeam}>{translate("musicRecommender.classic.next")}</button
                >
                <button
                  type="button"
                  class="cv-button"
                  disabled={isSubmitting}
                  onclick={resetInputs}>{translate("musicRecommender.reset")}</button
                >
              </div>
            {:else if state === "active" && index === STEP_MODE}
              <p class="cv-body1 cv-gutter-bottom">
                {translate("musicRecommender.classic.modeSelectDesc")}
              </p>
              <RadioGroup
                label={translate("musicRecommender.mode")}
                name="music-recommend-mode"
                options={modeOptions}
                value={mode}
                onchange={modeChanged}
                row
              />
              <div class="grid gap-4 pt-4 sm:grid-cols-2">
                <Select
                  id="music-region"
                  label={translate("shared.game.region")}
                  value={region}
                  options={regionOptions}
                  onchange={regionChanged}
                  disabled={isSubmitting}
                  fullWidth
                  helperText={region !== "jp"
                    ? translate("musicRecommender.regionNote")
                    : undefined}
                />
                <Select
                  id="music-source"
                  label={translate("musicRecommender.source")}
                  value={source}
                  options={sourceOptions}
                  onchange={sourceChanged}
                  disabled={isSubmitting}
                  fullWidth
                  helperText={translate("musicRecommender.sourceSwitchHint")}
                />
              </div>
              {@render stepButtons(getResult, true)}
            {:else if state === "active" && index === STEP_RESULT}
              <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
                <div class="cv-alert cv-alert--info" role="note">
                  <span class="cv-alert__icon"
                    ><Icon icon={classicIcon("mdi:information-outline")} /></span
                  >
                  <div class="cv-alert__message">
                    {translate("musicRecommender.classic.assumption")}
                  </div>
                </div>
                {#if data.status === "available" && formulaVersion === JP_MULTI_FORMULA_VERSION}
                  <div class="cv-alert cv-alert--warning" role="note">
                    <span class="cv-alert__icon"
                      ><Icon icon={classicIcon("mdi:alert-outline")} /></span
                    >
                    <div class="cv-alert__message">
                      {translate("musicRecommender.classic.multiEstimate")}
                    </div>
                  </div>
                {/if}
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    class="cv-button cv-button--contained"
                    disabled={isSubmitting}
                    onclick={() => (activeStep = STEP_MODE)}
                    >{translate("shared.shell.back")}</button
                  >
                  <TextField
                    variant="standard"
                    id="search-song-name"
                    label={translate("musicRecommender.classic.songName")}
                    bind:value={searchTitle}
                    size="small"
                    onkeyup={(event: KeyboardEvent) => {
                      if (event.key === "Enter") filterBySongName();
                    }}
                  >
                    {#snippet endAdornment()}
                      <button
                        type="button"
                        class="cv-icon-button cv-icon-button--small"
                        aria-label={translate("musicRecommender.classic.search")}
                        onclick={filterBySongName}><Icon icon="mdi:magnify" /></button
                      >
                    {/snippet}
                  </TextField>
                  <Select
                    id="music-metric"
                    label={translate("musicRecommender.metric")}
                    value={metric}
                    options={metricOptions}
                    onchange={metricChanged}
                    disabled={isSubmitting}
                    size="small"
                  />
                </div>

                <section aria-labelledby="results-heading" aria-busy={isSubmitting}>
                  <div class="flex flex-wrap items-baseline gap-x-3 py-2">
                    <h2 id="results-heading" class="cv-h6">
                      {translate("musicRecommender.results")}
                    </h2>
                  </div>

                  {#if isSubmitting}
                    <p role="status" class="sr-only">{translate("musicRecommender.loading")}</p>
                    <div class="flex justify-center py-6" aria-hidden="true">
                      <span class="cv-circular-progress"></span>
                    </div>
                  {:else if data.status === "unavailable"}
                    <div class="cv-alert cv-alert--error" role="alert">
                      <span class="cv-alert__icon"
                        ><Icon icon={classicIcon("mdi:alert-circle-outline")} /></span
                      >
                      <div class="cv-alert__message">
                        <p>{translate(getUnavailableMessageKey(data.reasonCode))}</p>
                        {#if data.reasonCode === "fetch-failed" || data.reasonCode === "http-error"}
                          <p>{translate("musicRecommender.fetchErrorDescription")}</p>
                        {/if}
                        {#if shouldShowFieldDetails}
                          {#if data.missingFields.length > 0}
                            <p>
                              {translate("musicRecommender.missingFields")}: {data.missingFields.join(
                                ", "
                              )}
                            </p>
                          {/if}
                          {#if data.invalidFields.length > 0}
                            <p>
                              {translate("musicRecommender.invalidFields")}: {data.invalidFields.join(
                                ", "
                              )}
                            </p>
                          {/if}
                        {/if}
                      </div>
                    </div>
                  {:else if hasInvalidInputs || hasSubmittedInvalidForm}
                    <div class="cv-alert cv-alert--warning" role="status">
                      <span class="cv-alert__icon"
                        ><Icon icon={classicIcon("mdi:alert-outline")} /></span
                      >
                      <div class="cv-alert__message">
                        {translate("musicRecommender.incomplete")}
                      </div>
                    </div>
                  {:else if filteredResults.length === 0}
                    <div class="cv-alert cv-alert--info" role="status">
                      <span class="cv-alert__icon"
                        ><Icon icon={classicIcon("mdi:information-outline")} /></span
                      >
                      <div class="cv-alert__message">
                        <p>{translate("musicRecommender.empty")}</p>
                        <p>{translate("musicRecommender.emptyDescription")}</p>
                      </div>
                    </div>
                  {:else}
                    <div class="cv-table-container cv-paper cv-elevation-1 music-recommend-table">
                      <table class="cv-table cv-table--small cv-table--hover">
                        <caption class="sr-only">{translate("musicRecommender.results")}</caption>
                        <thead>
                          <tr>
                            <th scope="col" class="cv-cell--center"
                              ><span class="sr-only">{translate("musicRecommender.rank")}</span
                              ><span aria-hidden="true">#</span></th
                            >
                            <th scope="col" aria-sort={ariaSort("title")}>
                              {@render sortLabel(
                                "title",
                                translate("musicRecommender.classic.musicName")
                              )}
                            </th>
                            <th scope="col" aria-sort={ariaSort("level")}>
                              {@render sortLabel("level", translate("shared.game.difficulty"))}
                            </th>
                            <th
                              scope="col"
                              class="cv-cell--center"
                              aria-sort={ariaSort("musicTime")}
                            >
                              {@render sortLabel(
                                "musicTime",
                                translate("musicRecommender.classic.actualPlaybackTime")
                              )}
                            </th>
                            <th
                              scope="col"
                              class="cv-cell--center"
                              aria-sort={ariaSort("noteCount")}
                            >
                              {@render sortLabel(
                                "noteCount",
                                translate("musicRecommender.classic.noteCount")
                              )}
                            </th>
                            {#if !isMulti}
                              <th
                                scope="col"
                                class="cv-cell--right"
                                aria-sort={ariaSort("lowScore")}
                              >
                                {@render sortLabel(
                                  "lowScore",
                                  translate("musicRecommender.classic.lowScore")
                                )}
                              </th>
                            {/if}
                            <th scope="col" class="cv-cell--right" aria-sort={ariaSort("score")}>
                              {@render sortLabel(
                                "score",
                                translate(
                                  isMulti
                                    ? "musicRecommender.classic.result"
                                    : "musicRecommender.classic.highScore"
                                )
                              )}
                            </th>
                            <th
                              scope="col"
                              class="cv-cell--right"
                              aria-sort={ariaSort("eventPoints")}
                            >
                              {@render sortLabel(
                                "eventPoints",
                                translate("musicRecommender.eventPoints")
                              )}
                            </th>
                            <th scope="col" class="cv-cell--center"
                              >{translate("musicRecommender.classic.action")}</th
                            >
                          </tr>
                        </thead>
                        <tbody>
                          {#each pageResults as result (chartKey(result))}
                            {@const jacket = jacketUrl(result)}
                            <tr>
                              <td class="cv-cell--center tabular-nums">{rankOf(result)}</td>
                              <th scope="row">
                                <span class="music-recommend-song">
                                  <span class="music-recommend-jacket" aria-hidden="true">
                                    {#if jacket}
                                      <AssetImage
                                        src={jacket}
                                        alt=""
                                        loadMode="visible"
                                        imageClass="size-full object-cover"
                                        buttonClass="block size-full overflow-hidden"
                                      />
                                    {:else}
                                      <Icon icon="mdi:playlist-music-outline" />
                                    {/if}
                                  </span>
                                  <span class="min-w-0">
                                    <span class="block" title={songTitleText(result)}
                                      ><ContentTrans
                                        variant="body2"
                                        original={songTitle(result)}
                                        contentKey={result.title === null
                                          ? undefined
                                          : `music_titles:${result.musicId}`}
                                      /></span
                                    >
                                    <span
                                      class="cv-caption cv-text-secondary block"
                                      title={songMeta(result)}>{songMeta(result)}</span
                                    >
                                  </span>
                                </span>
                              </th>
                              <td>
                                <span
                                  class={`cv-chip cv-chip--small cv-chip-difficulty--${result.difficulty}`}
                                >
                                  <span class="cv-chip__label"
                                    >{result.level ?? difficultyLabel(result.difficulty)}</span
                                  >
                                </span>
                              </td>
                              <td class="cv-cell--center tabular-nums">{result.musicTime}</td>
                              <td class="cv-cell--center tabular-nums"
                                >{formatNumber(result.noteCount)}</td
                              >
                              {#if !isMulti}
                                <td class="cv-cell--right tabular-nums"
                                  >{formatNumber(result.lowScore)}</td
                                >
                              {/if}
                              <td class="cv-cell--right tabular-nums"
                                >{formatNumber(result.score)}</td
                              >
                              <td class="cv-cell--right tabular-nums"
                                >{formatNumber(result.eventPoints)}</td
                              >
                              <td class="cv-cell--center">
                                <a
                                  class="cv-icon-button cv-icon-button--primary"
                                  href={musicHref(result)}
                                  target="_blank"
                                  rel="noopener"
                                  aria-label={songTitle(result)}
                                  ><Icon icon="mdi:open-in-new" aria-hidden="true" /></a
                                >
                              </td>
                            </tr>
                          {/each}
                        </tbody>
                      </table>
                    </div>
                    <div class="cv-table-pagination">
                      <p class="cv-table-pagination__label tabular-nums">
                        {translateInterpolated("musicRecommender.classic.rowRange", {
                          from: formatNumber(pageStart + 1),
                          to: formatNumber(pageStart + pageResults.length),
                          count: formatNumber(sortedResults.length)
                        })}
                      </p>
                      {#if pageCount > 1}
                        <Pagination count={pageCount} bind:page={resultPage} size="small" />
                      {/if}
                    </div>
                  {/if}
                </section>
              </div>
            {/if}
          </div>
        </li>
      {/each}
    </ol>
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
</ClassicPage>

<ClassicSection id="provenance-heading" title={translate("musicRecommender.provenance")}>
  <div class="cv-grid-out">
    <div class="cv-grid-out-row">
      <span class="cv-grid-out-label">{translate("musicRecommender.sourceSelected")}</span>
      <span class="cv-grid-out-value">{sourceLabel}</span>
    </div>
    <div class="cv-grid-out-row">
      <span class="cv-grid-out-label">{translate("musicRecommender.formulaVersion")}</span>
      <span class="cv-grid-out-value">{formulaVersion}</span>
    </div>
    <div class="cv-grid-out-row">
      <span class="cv-grid-out-label">{translate("musicRecommender.sourceHash")}</span>
      <span class="cv-grid-out-value music-recommend-code"
        >{sourceHash ?? translate("shared.status.notAvailable")}</span
      >
    </div>
    <div class="cv-grid-out-row">
      <span class="cv-grid-out-label">{translate("musicRecommender.lastModified")}</span>
      <span class="cv-grid-out-value music-recommend-code"
        >{sourceLastModifiedAt ?? translate("shared.status.notAvailable")}</span
      >
    </div>
  </div>
  {#if data.source}
    <a class="cv-link cv-body2" href={data.source.url} target="_blank" rel="noreferrer">
      {translate("musicRecommender.openSource")}
    </a>
  {/if}
</ClassicSection>

<style>
  .music-recommend-beta {
    margin-block: var(--cv-spacing);
  }

  .music-recommend-skills {
    margin-top: calc(var(--cv-spacing) * 2);
  }

  /* Headers stay on one line; the table scrolls sideways on narrow screens. */
  .music-recommend-table {
    overflow-x: auto;
  }

  .music-recommend-table th[scope="col"] {
    white-space: nowrap;
  }

  .music-recommend-table th[scope="row"] {
    min-width: 16rem;
  }

  .music-recommend-song {
    display: flex;
    align-items: center;
    gap: var(--cv-spacing);
    min-width: 0;
  }

  .music-recommend-jacket {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    overflow: hidden;
    border-radius: 4px;
    background-color: var(--cv-action-hover);
  }

  .music-recommend-code {
    overflow-wrap: anywhere;
    font-family: ui-monospace, monospace;
    font-size: 0.8125rem;
  }
</style>
