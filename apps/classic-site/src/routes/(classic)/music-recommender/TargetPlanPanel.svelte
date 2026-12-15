<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Checkbox, classicIcon, Select, Switch, TextField } from "@platform/ui-classic";
  import { MUSIC_META_DIFFICULTIES } from "#tools/lib/music-recommender.js";
  import { formatPlayTime } from "#tools/lib/plan-play-time.js";
  import {
    buildPlanQuery,
    parseTargetPlanQuery,
    type PlanFormInputs
  } from "#tools/lib/target-plan-query.js";
  import type { PageProps } from "./$types";

  type PageData = PageProps["data"];
  type Metric = PageData["metric"];
  type Props = {
    plan: PageData["plan"];
    metric: Metric;
    sourceLabel: string;
    formulaVersion: string;
    busy: boolean;
    translate: (key: string) => string;
    formatNumber: (value: number | null) => string;
    /** Returns false when the request was not sent, for example because the deck inputs are invalid. */
    onSubmit: (params: Record<string, string>) => boolean;
  };

  let {
    plan,
    metric,
    sourceLabel,
    formulaVersion,
    busy,
    translate,
    formatNumber,
    onSubmit
  }: Props = $props();

  let target = $state(getInitialInputs().target);
  let objective = $state(getInitialInputs().objective);
  let maxPlays = $state(getInitialInputs().maxPlays);
  let maxLiveBonus = $state(getInitialInputs().maxLiveBonus);
  let overhead = $state(getInitialInputs().overhead);
  let allowRepeats = $state(getInitialInputs().allowRepeats);
  let selectedDifficulties = $state<string[]>(getInitialDifficulties());
  let requiredSongs = $state(getInitialInputs().requiredSongs);
  let hasSubmitted = $state(false);
  let isDeckBlocked = $state(false);

  function getInitialInputs(): PlanFormInputs {
    return plan.inputs;
  }

  function getInitialDifficulties(): string[] {
    const chosen = plan.inputs.difficulties;
    return chosen.length > 0 ? [...chosen] : [...MUSIC_META_DIFFICULTIES];
  }

  function interpolate(key: string, values: Record<string, string | number>): string {
    return Object.entries(values).reduce(
      (message, [name, value]) => message.replaceAll(`{${name}}`, String(value)),
      translate(key)
    );
  }

  function toggleDifficulty(difficulty: string): void {
    selectedDifficulties = selectedDifficulties.includes(difficulty)
      ? selectedDifficulties.filter((entry) => entry !== difficulty)
      : [...selectedDifficulties, difficulty];
  }

  const formValues = $derived<PlanFormInputs>({
    target,
    objective,
    maxPlays,
    maxLiveBonus,
    overhead,
    allowRepeats,
    // Every difficulty selected means no restriction, which is how the query expresses it.
    difficulties:
      selectedDifficulties.length === MUSIC_META_DIFFICULTIES.length
        ? []
        : MUSIC_META_DIFFICULTIES.filter((difficulty) => selectedDifficulties.includes(difficulty)),
    requiredSongs
  });
  const parsed = $derived(parseTargetPlanQuery(new URLSearchParams(buildPlanQuery(formValues))));
  const problemFields = $derived(
    parsed.status === "invalid" ? [...parsed.missingFields, ...parsed.invalidFields] : []
  );
  const showErrors = $derived(hasSubmitted || plan.status === "invalid");
  const overheadError = $derived.by(() => {
    if (parsed.status !== "invalid") return null;
    if (parsed.missingFields.includes("overhead")) return "musicRecommender.planOverheadRequired";
    return parsed.invalidFields.includes("overhead")
      ? "musicRecommender.planOverheadInvalid"
      : null;
  });
  const errors = $derived({
    target: problemFields.includes("target") ? "musicRecommender.planTargetInvalid" : null,
    maxPlays: problemFields.includes("maxPlays") ? "musicRecommender.planMaxPlaysInvalid" : null,
    maxLiveBonus: problemFields.includes("maxLiveBonus")
      ? "musicRecommender.planMaxLiveBonusInvalid"
      : null,
    overhead: overheadError,
    repeats: problemFields.includes("repeats") ? "musicRecommender.planRepeatsRequired" : null,
    difficulties:
      selectedDifficulties.length === 0 ? "musicRecommender.planDifficultiesRequired" : null,
    required: problemFields.some((field) => field.startsWith("required"))
      ? "musicRecommender.planRequiredInvalid"
      : null
  });
  const hasErrors = $derived(
    Boolean(
      errors.target ||
      errors.maxPlays ||
      errors.maxLiveBonus ||
      errors.overhead ||
      errors.repeats ||
      errors.difficulties ||
      errors.required
    )
  );

  const objectiveOptions = $derived([
    { value: "fewestPlays", label: translate("musicRecommender.planObjectiveFewest") },
    {
      value: "leastOvershoot",
      label: translate("musicRecommender.planObjectiveLeastOvershoot")
    },
    { value: "shortestTime", label: translate("musicRecommender.planObjectiveShortestTime") }
  ]);

  function labelFor(target: Metric): string {
    return translate(
      target === "score"
        ? "musicRecommender.planMetricScore"
        : "musicRecommender.planMetricEventPoints"
    );
  }

  // The form follows the metric chosen for the recommendations; a finished plan describes the
  // metric it was calculated for, even if the selection has changed since.
  const metricLabel = $derived(labelFor(metric));
  const resultMetric = $derived<Metric>(plan.status === "ready" ? plan.plan.metric : metric);
  const resultMetricLabel = $derived(labelFor(resultMetric));
  const otherResultMetricLabel = $derived(
    labelFor(resultMetric === "score" ? "eventPoints" : "score")
  );

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    hasSubmitted = true;
    isDeckBlocked = false;
    if (hasErrors) return;
    isDeckBlocked = !onSubmit(buildPlanQuery(formValues));
  }

  function getUnavailableMessageKey(reason: string): string {
    switch (reason) {
      case "yields-unavailable":
        return "musicRecommender.planYieldsUnavailable";
      case "no-candidates":
        return "musicRecommender.planNoCandidates";
      case "required-unavailable":
        return "musicRecommender.planRequiredUnavailable";
      case "plays-limit":
        return "musicRecommender.planPlaysLimit";
      case "target-unreachable":
        return "musicRecommender.planTargetUnreachable";
      case "out-of-bounds":
        return "musicRecommender.planOutOfBounds";
      case "live-bonus-limit":
        return "musicRecommender.planLiveBonusLimit";
      case "boost-not-in-table":
        return "musicRecommender.planBoostNotInTable";
      case "live-bonus-unavailable":
        return "musicRecommender.planLiveBonusUnavailable";
      case "time-region-unverified":
        return "musicRecommender.planTimeRegionUnverified";
      default:
        return "musicRecommender.planInvalidSettings";
    }
  }

  function getOptimalNoteKey(planObjective: PlanFormInputs["objective"]): string {
    switch (planObjective) {
      case "fewestPlays":
        return "musicRecommender.planOptimalFewest";
      case "leastOvershoot":
        return "musicRecommender.planOptimalLeastOvershoot";
      default:
        return "musicRecommender.planOptimalShortestTime";
    }
  }
</script>

<section aria-labelledby="plan-heading" aria-busy={busy}>
  <h2 id="plan-heading" class="cv-page-header">{translate("musicRecommender.planTitle")}</h2>
  <div class="cv-container-content">
    <p class="cv-body2 cv-text-secondary cv-gutter-bottom">
      {translate("musicRecommender.planDescription")}
    </p>

    <form class="grid gap-4" onsubmit={submit} novalidate>
      <div class="grid gap-4 sm:grid-cols-2">
        <TextField
          id="plan-target"
          label={interpolate("musicRecommender.planTarget", { metric: metricLabel })}
          bind:value={target}
          inputmode="numeric"
          fullWidth
          error={showErrors && Boolean(errors.target)}
          helperText={showErrors && errors.target ? translate(errors.target) : undefined}
        />
        <Select
          id="plan-objective"
          label={translate("musicRecommender.planObjective")}
          value={objective}
          options={objectiveOptions}
          onchange={(next) => (objective = next as PlanFormInputs["objective"])}
          disabled={busy}
          fullWidth
        />
        <TextField
          id="plan-max-plays"
          label={translate("musicRecommender.planMaxPlays")}
          bind:value={maxPlays}
          inputmode="numeric"
          fullWidth
          error={showErrors && Boolean(errors.maxPlays)}
          helperText={showErrors && errors.maxPlays ? translate(errors.maxPlays) : undefined}
        />
        <TextField
          id="plan-max-live-bonus"
          label={translate("musicRecommender.planMaxLiveBonus")}
          bind:value={maxLiveBonus}
          inputmode="numeric"
          fullWidth
          error={showErrors && Boolean(errors.maxLiveBonus)}
          helperText={showErrors && errors.maxLiveBonus
            ? translate(errors.maxLiveBonus)
            : translate("musicRecommender.planMaxLiveBonusHint")}
        />
        <TextField
          id="plan-overhead"
          label={translate("musicRecommender.planOverhead")}
          bind:value={overhead}
          inputmode="numeric"
          fullWidth
          error={showErrors && Boolean(errors.overhead)}
          helperText={showErrors && errors.overhead
            ? translate(errors.overhead)
            : translate("musicRecommender.planOverheadHint")}
        />
        <div>
          <Switch
            checked={allowRepeats}
            label={translate("musicRecommender.planAllowRepeats")}
            onchange={(checked) => (allowRepeats = checked)}
          />
          <p class="cv-caption cv-text-secondary">
            {translate("musicRecommender.planAllowRepeatsDescription")}
          </p>
          {#if showErrors && errors.repeats}<p class="cv-caption cv-color-error" role="alert">
              {translate(errors.repeats)}
            </p>{/if}
        </div>
      </div>

      <fieldset class="cv-form-control">
        <legend class="cv-form-label">{translate("musicRecommender.planDifficulties")}</legend>
        <div class="cv-form-group cv-form-group--row">
          {#each MUSIC_META_DIFFICULTIES as difficulty (difficulty)}
            <Checkbox
              checked={selectedDifficulties.includes(difficulty)}
              label={difficulty}
              onchange={() => toggleDifficulty(difficulty)}
            />
          {/each}
        </div>
        {#if showErrors && errors.difficulties}<p class="cv-caption cv-color-error" role="alert">
            {translate(errors.difficulties)}
          </p>{/if}
      </fieldset>

      <TextField
        id="plan-required"
        label={translate("musicRecommender.planRequired")}
        bind:value={requiredSongs}
        placeholder={translate("musicRecommender.planRequiredPlaceholder")}
        fullWidth
        error={showErrors && Boolean(errors.required)}
        helperText={showErrors && errors.required
          ? translate(errors.required)
          : translate("musicRecommender.planRequiredHint")}
      />

      <div>
        <button
          class="cv-button cv-button--contained cv-button--primary"
          type="submit"
          disabled={busy}
        >
          {translate("musicRecommender.planSubmit")}
        </button>
      </div>
      {#if isDeckBlocked}
        <p class="cv-body2 cv-color-error" role="alert">
          {translate("musicRecommender.planDeckInvalid")}
        </p>
      {/if}
    </form>

    <div class="pt-4" aria-live="polite">
      {#if busy}
        <div role="status">
          <span class="cv-skeleton cv-skeleton--text block w-2/3" aria-hidden="true"></span>
          <span class="cv-skeleton cv-skeleton--text block w-1/2" aria-hidden="true"></span>
          <span class="sr-only">{translate("musicRecommender.planLoading")}</span>
        </div>
      {:else if plan.status === "idle"}
        <div class="cv-alert cv-alert--info" role="note">
          <span class="cv-alert__icon"><Icon icon={classicIcon("mdi:information-outline")} /></span>
          <div class="cv-alert__message">{translate("musicRecommender.planIdle")}</div>
        </div>
      {:else if plan.status === "invalid"}
        <div class="cv-alert cv-alert--warning" role="alert">
          <span class="cv-alert__icon"><Icon icon={classicIcon("mdi:alert-outline")} /></span>
          <div class="cv-alert__message">{translate("musicRecommender.planInvalidSettings")}</div>
        </div>
      {:else if plan.status === "unavailable"}
        <div class="cv-alert cv-alert--error" role="alert">
          <span class="cv-alert__icon"><Icon icon={classicIcon("mdi:alert-circle-outline")} /></span
          >
          <div class="cv-alert__message">
            <p>{translate(getUnavailableMessageKey(plan.reason))}</p>
            {#if plan.reason === "out-of-bounds"}
              <p>{translate("musicRecommender.planOutOfBoundsHint")}</p>
            {/if}
            {#if plan.reason === "yields-unavailable"}
              <p>{translate("musicRecommender.planYieldsUnavailableHint")}</p>
            {/if}
          </div>
        </div>
      {:else}
        <h3 class="cv-h6">{translate("musicRecommender.planResult")}</h3>
        <p class="cv-body2 cv-text-secondary cv-gutter-bottom">
          {translate(getOptimalNoteKey(plan.plan.objective))}
        </p>
        <dl class="cv-grid-out plan-summary">
          <div class="cv-grid-out-row">
            <dt class="cv-grid-out-label">{translate("musicRecommender.planPlays")}</dt>
            <dd class="cv-grid-out-value">{formatNumber(plan.plan.plays)}</dd>
          </div>
          <div class="cv-grid-out-row">
            <dt class="cv-grid-out-label">{translate("musicRecommender.planLiveBonus")}</dt>
            <dd class="cv-grid-out-value">
              {plan.liveBonus.status === "available"
                ? formatNumber(plan.liveBonus.total)
                : translate("musicRecommender.planLiveBonusUnknown")}
            </dd>
          </div>
          <div class="cv-grid-out-row">
            <dt class="cv-grid-out-label">{translate("musicRecommender.planPlayTime")}</dt>
            <dd class="cv-grid-out-value">
              {plan.playTime.status === "available"
                ? formatPlayTime(plan.playTime.total)
                : translate("musicRecommender.planPlayTimeUnknown")}
            </dd>
          </div>
          <div class="cv-grid-out-row">
            <dt class="cv-grid-out-label">
              {interpolate("musicRecommender.planTarget", { metric: resultMetricLabel })}
            </dt>
            <dd class="cv-grid-out-value">{formatNumber(plan.plan.target)}</dd>
          </div>
          <div class="cv-grid-out-row">
            <dt class="cv-grid-out-label">
              {interpolate("musicRecommender.planTotal", { metric: resultMetricLabel })}
            </dt>
            <dd class="cv-grid-out-value">{formatNumber(plan.plan.total)}</dd>
          </div>
          <div class="cv-grid-out-row">
            <dt class="cv-grid-out-label">{translate("musicRecommender.planOvershoot")}</dt>
            <dd class="cv-grid-out-value">{formatNumber(plan.plan.overshoot)}</dd>
          </div>
          <div class="cv-grid-out-row">
            <dt class="cv-grid-out-label">
              {interpolate("musicRecommender.planTotal", { metric: otherResultMetricLabel })}
            </dt>
            <dd class="cv-grid-out-value">
              {formatNumber(
                plan.plan.metric === "score" ? plan.plan.totals.eventPoints : plan.plan.totals.score
              )}
            </dd>
          </div>
        </dl>

        <div class="cv-table-container cv-paper cv-elevation-1 mt-4">
          <table class="cv-table cv-table--small">
            <caption class="sr-only">{translate("musicRecommender.planResult")}</caption>
            <thead>
              <tr>
                <th scope="col">{translate("musicRecommender.song")}</th>
                <th scope="col">{translate("shared.game.difficulty")}</th>
                <th scope="col" class="cv-cell--right">{translate("musicRecommender.planPlays")}</th
                >
                <th scope="col" class="cv-cell--right"
                  >{translate("musicRecommender.planPerLive")}</th
                >
                <th scope="col" class="cv-cell--right"
                  >{translate("musicRecommender.planSubtotal")}</th
                >
              </tr>
            </thead>
            <tbody>
              {#each plan.plan.items as item (`${item.musicId}-${item.difficulty}`)}
                <tr>
                  <th scope="row">
                    {interpolate("musicRecommender.songId", { id: item.musicId })}
                    {#if item.required}<span class="cv-chip cv-chip--small cv-chip--outlined"
                        ><span class="cv-chip__label"
                          >{translate("musicRecommender.planRequiredBadge")}</span
                        ></span
                      >{/if}
                  </th>
                  <td>{item.difficulty}</td>
                  <td class="cv-cell--right tabular-nums">{formatNumber(item.plays)}</td>
                  <td class="cv-cell--right tabular-nums">{formatNumber(item.yieldPerPlay)}</td>
                  <td class="cv-cell--right tabular-nums">{formatNumber(item.subtotal)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        <ul class="cv-body2 cv-text-secondary plan-assumptions">
          <li>
            {interpolate("musicRecommender.planBasedOn", {
              source: sourceLabel,
              formula: formulaVersion
            })}
          </li>
          <li>{translate("musicRecommender.planAssumptionDeck")}</li>
          {#if plan.liveBonus.status === "available"}
            <li>
              {interpolate("musicRecommender.planAssumptionLiveBonus", {
                count: formatNumber(plan.liveBonus.perLive)
              })}
            </li>
            {#if plan.liveBonus.perLive === 0 && plan.liveBonus.limit !== null}
              <li>{translate("musicRecommender.planAssumptionLiveBonusFree")}</li>
            {/if}
          {:else if plan.liveBonus.status === "not-in-table"}
            <li>{translate("musicRecommender.planAssumptionLiveBonusNotInTable")}</li>
          {:else}
            <li>{translate("musicRecommender.planAssumptionLiveBonusUnavailable")}</li>
          {/if}
          {#if plan.playTime.status === "available"}
            <li>
              {interpolate("musicRecommender.planAssumptionPlayTime", {
                seconds: formatNumber(plan.playTime.overhead)
              })}
            </li>
          {:else if plan.playTime.status === "no-overhead"}
            <li>{translate("musicRecommender.planAssumptionPlayTimeNoOverhead")}</li>
          {:else}
            <li>{translate("musicRecommender.planAssumptionPlayTimeRegion")}</li>
          {/if}
          <li>{translate("musicRecommender.planAssumptionLimits")}</li>
        </ul>
      {/if}
    </div>
  </div>
</section>

<style>
  .plan-summary dd {
    margin: 0;
  }

  .plan-assumptions {
    margin: calc(var(--cv-spacing) * 2) 0 0;
    padding-inline-start: calc(var(--cv-spacing) * 3);
    list-style: disc;
  }
</style>
