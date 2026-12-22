<script lang="ts">
  import { textLinkClass } from "#lib/components/content/text-link.js";
  import Empty from "#lib/components/content/Empty.svelte";
  // Event › Song pick (spec III.2.e): event points per live and per hour of every song for the
  // visitor's team (the owned cards with the highest bonus), and a plan to reach a target with
  // the fewest plays, the shortest time or the least overflow. JP community formula, as the
  // tools site uses it (packages/sekai-domain › event-points, event-plan).
  import Button from "#lib/components/content/Button.svelte";
  import { THUMB_ROW_OF_5 } from "#lib/components/content/thumb-grid.js";
  import {
    formatMusicLevel,
    livePlayTime,
    musicDifficultyColors,
    planEventTarget,
    pointsPerHour,
    teamSkillSlots,
    TENTHS_PER_SECOND,
    unitColorByCode,
    type BoostRow,
    type EventPointMode,
    type PickDifficulty,
    type PlanObjective
  } from "@platform/sekai-domain";
  import Segmented from "#lib/components/Segmented.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { formatDuration, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { PlannerInput } from "#lib/local/local-data.js";
  import type { EventDetailData } from "#lib/server/loaders/events.js";
  import type { PickRow, TeamMember } from "#lib/server/loaders/event-pick.js";
  import LayerLink from "../LayerLink.svelte";
  import { useView, withParam } from "../view-context.js";
  import { pickTeam, plannerKey, type OwnedBonusCard } from "./event-data.js";

  type Tab = "overview" | "rank" | "bonus" | "pick" | "story";
  let {
    data,
    now,
    owned,
    ownedLoading,
    setTab
  }: {
    data: EventDetailData;
    now: number;
    owned: readonly OwnedBonusCard[];
    ownedLoading: boolean;
    setTab: (tab: Tab) => void;
  } = $props();
  const text = useText();
  const view = useView();

  const region = $derived(data.region);
  const account = $derived(local.account(region));
  const event = $derived(data.event);
  const locale = $derived(text().locale);
  const fmt = (value: number): string => formatNumber(Math.round(value), locale);

  // ---- inputs: the planner's in local data, the team's and the live's in the view URL ----
  const key = $derived(plannerKey(region, event.id));
  const defaults: PlannerInput = { current: 0, target: 0, objective: "plays", mode: "solo" };
  const saved = $derived({ ...defaults, ...local.data.planner[key] });
  const save = (change: Partial<PlannerInput>): void =>
    local.set("planner", { ...local.data.planner, [key]: { ...saved, ...change } });

  const param = (name: string): string | null => view.url().searchParams.get(name);
  const setParam = (name: string, value: string | null): void =>
    view.setUrl(withParam(view.url(), name, value === "" ? null : value));
  const numberParam = (name: string, min: number): number | null => {
    const value = Number(param(name) ?? "");
    return param(name) !== null && Number.isFinite(value) && value >= min ? value : null;
  };

  const difficulties: readonly PickDifficulty[] = ["expert", "master", "append"];
  const difficulty: PickDifficulty = $derived(
    difficulties.find((item) => item === param("diff")) ?? "master"
  );
  const boostCost = $derived(numberParam("boost", 0) ?? 1);
  const gap = $derived(numberParam("gap", 0));
  const powerOverride = $derived(numberParam("power", 1));
  const bonusOverride = $derived(numberParam("bonus", 0));
  const skillOverride = $derived(numberParam("skill", 0));

  // ---- the team: the five owned cards with the highest bonus ----
  const team = $derived(pickTeam(owned));
  const teamIds = $derived(team.map((card) => card.id).join(","));
  let members = $state<TeamMember[] | null>(null);
  $effect(() => {
    const ids = teamIds;
    members = null;
    if (ids === "") return;
    let live = true;
    fetch(`/event/${region}/${event.id}/team?ids=${ids}`)
      .then((response) => (response.ok ? (response.json() as Promise<TeamMember[]>) : []))
      .then(
        (loaded) => {
          if (live) members = loaded;
        },
        () => {
          if (live) members = [];
        }
      );
    return () => {
      live = false;
    };
  });
  const complete = $derived(
    team.length === 5 &&
      members !== null &&
      members.length === 5 &&
      members.every((member) => member.power !== null)
  );
  const teamPower = $derived(
    complete ? (members ?? []).reduce((sum, member) => sum + (member.power ?? 0), 0) : null
  );
  const teamBonus = $derived(
    team.length > 0 ? Math.round(team.reduce((sum, card) => sum + card.bonus, 0) * 10) / 10 : null
  );
  const teamSkills = $derived(
    complete ? teamSkillSlots((members ?? []).map((member) => member.skill)) : null
  );

  const power = $derived(powerOverride ?? teamPower);
  const bonus = $derived(bonusOverride ?? teamBonus);
  const skills = $derived(
    skillOverride !== null ? Array.from({ length: 6 }, () => skillOverride) : teamSkills
  );
  const ready = $derived(power !== null && bonus !== null && skills !== null);

  // ---- per-live points from the server (multiplier 1; the live bonus multiplies after) ----
  type PickResponse =
    | { status: "available"; rows: PickRow[]; boosts: BoostRow[] }
    | { status: "unavailable"; reason: "region" | "data"; boosts: BoostRow[] };
  let response = $state<PickResponse | null>(null);
  /** The difficulty the shown rows were computed for: the chip moves at once, the rows follow. */
  let shownDifficulty = $state<PickDifficulty>("master");
  let loading = $state(false);
  let failed = $state(false);
  const request = $derived(
    ready
      ? new URLSearchParams({
          mode: saved.mode,
          difficulty,
          power: String(Math.round(power ?? 0)),
          bonus: String(bonus ?? 0),
          boost: "1",
          skills: (skills ?? []).join(",")
        }).toString()
      : null
  );
  $effect(() => {
    const query = request;
    const asked = difficulty;
    if (query === null) return;
    let live = true;
    loading = true;
    failed = false;
    const timer = setTimeout(() => {
      fetch(`/event/${region}/${event.id}/pick?${query}`)
        .then((result) => {
          if (!result.ok) throw new Error(String(result.status));
          return result.json() as Promise<PickResponse>;
        })
        .then(
          (loaded) => {
            if (!live) return;
            response = loaded;
            shownDifficulty = asked;
          },
          () => {
            if (live) failed = true;
          }
        )
        .finally(() => {
          if (live) loading = false;
        });
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  });

  const boosts = $derived(response?.boosts ?? []);
  const boostRate = $derived(boosts.find((row) => row.cost === boostCost)?.rate ?? null);

  type Ranked = PickRow & { pointsPerLive: number; time: number | null; perHour: number };
  const ranked: Ranked[] = $derived.by(() => {
    if (response?.status !== "available" || boostRate === null) return [];
    return response.rows
      .map((row) => {
        const pointsPerLive = row.points * boostRate;
        const time = livePlayTime(row.musicTime, gap);
        const songTime = Math.round(row.musicTime * TENTHS_PER_SECOND);
        return {
          ...row,
          pointsPerLive,
          time,
          perHour: pointsPerHour(pointsPerLive, time ?? songTime)
        };
      })
      .sort(
        (left, right) => right.perHour - left.perHour || right.pointsPerLive - left.pointsPerLive
      );
  });
  let shown = $state(20);
  const topPerHour = $derived(ranked[0]?.perHour ?? 0);
  const titles = $derived(new Map(ranked.map((row) => [String(row.musicId), row])));

  // ---- reach a goal ----
  const objectives: Record<PlannerInput["objective"], PlanObjective> = {
    plays: "fewestPlays",
    time: "shortestTime",
    overflow: "leastOvershoot"
  };
  const need = $derived(Math.max(0, saved.target - saved.current));
  const plan = $derived(
    need > 0 && ranked.length > 0
      ? planEventTarget({
          yields: ranked.map((row) => ({
            key: String(row.musicId),
            points: row.pointsPerLive,
            time: row.time
          })),
          target: need,
          objective: objectives[saved.objective]
        })
      : null
  );
  const end = $derived(event.aggregateAt ?? event.closedAt);
  const hoursLeft = $derived(end !== null && end > now ? (end - now) / 3_600_000 : null);
  const planHours = $derived(
    plan?.status === "ready" && plan.time !== null ? plan.time / TENTHS_PER_SECOND / 3600 : null
  );

  const targetChips = $derived.by(() => {
    const chips = [2_000_000, 3_000_000, 5_000_000].map((value) => ({
      value,
      label: text().f("event.pick.millions", { count: value / 1_000_000 })
    }));
    return chips;
  });

  const readNumber = (event: Event): number => {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  };

  const inputClass =
    "min-h-10 w-full border border-line2 bg-surf px-2 font-mono text-base font-bold focus:outline-2 focus:outline-hi";
</script>

<div class="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
  <div class="flex flex-col gap-4">
    <Section title={text().t("event.pick.title")}>
      <div class="flex flex-wrap gap-2">
        <Segmented
          label={text().t("event.pick.mode")}
          options={[
            { value: "solo", label: text().t("event.pick.solo") },
            { value: "auto", label: text().t("event.pick.auto") }
          ]}
          value={saved.mode}
          onchange={(value: EventPointMode) => save({ mode: value })}
        />
        <Segmented
          label={text().t("event.pick.difficulty")}
          mono
          options={[
            { value: "expert", label: "EXPERT" },
            { value: "master", label: "MASTER" },
            { value: "append", label: "APPEND" }
          ]}
          value={difficulty}
          onchange={(value: PickDifficulty) => setParam("diff", value === "master" ? null : value)}
        />
      </div>

      <div class="grid grid-cols-2 items-end gap-2 sm:grid-cols-4">
        <label class="flex flex-col gap-1 text-xs text-muted">
          {text().t("event.pick.power")}
          <input
            class={inputClass}
            type="number"
            inputmode="numeric"
            min="1"
            placeholder={teamPower === null ? "" : String(teamPower)}
            value={powerOverride ?? teamPower ?? ""}
            onchange={(e) => setParam("power", (e.currentTarget as HTMLInputElement).value)}
          />
        </label>
        <label class="flex flex-col gap-1 text-xs text-muted">
          {text().t("event.pick.bonus")}
          <input
            class={inputClass}
            type="number"
            inputmode="decimal"
            min="0"
            value={bonusOverride ?? teamBonus ?? ""}
            onchange={(e) => setParam("bonus", (e.currentTarget as HTMLInputElement).value)}
          />
        </label>
        <label class="flex flex-col gap-1 text-xs text-muted">
          {text().t("event.pick.skill")}
          <input
            class={inputClass}
            type="number"
            inputmode="numeric"
            min="0"
            placeholder={teamSkills
              ? String(Math.round(teamSkills.reduce((a, b) => a + b, 0) / 6))
              : ""}
            value={skillOverride ?? ""}
            onchange={(e) => setParam("skill", (e.currentTarget as HTMLInputElement).value)}
          />
        </label>
        <label class="flex flex-col gap-1 text-xs text-muted">
          {text().t("event.pick.gap")}
          <input
            class={inputClass}
            type="number"
            inputmode="numeric"
            min="0"
            value={gap ?? ""}
            onchange={(e) => setParam("gap", (e.currentTarget as HTMLInputElement).value)}
          />
        </label>
      </div>

      {#if boosts.length > 0}
        <label class="flex items-center gap-2 text-xs text-muted">
          {text().t("event.pick.liveBonus")}
          <select
            class="min-h-10 border border-line2 bg-surf px-2 font-mono text-sm font-bold text-fg"
            value={String(boostCost)}
            onchange={(e) => setParam("boost", (e.currentTarget as HTMLSelectElement).value)}
          >
            {#each boosts as row (row.cost)}
              <option value={String(row.cost)}
                >{text().f("event.pick.boostOption", { cost: row.cost, rate: row.rate })}</option
              >
            {/each}
          </select>
        </label>
      {/if}

      {#if !ready}
        <Empty dashed>
          {text().t(
            ownedLoading || (team.length === 5 && members === null)
              ? "event.pick.teamLoading"
              : "event.pick.needInputs"
          )}
        </Empty>
      {:else if failed || response?.status === "unavailable"}
        <Empty dashed>
          {text().t(
            response?.status === "unavailable" && response.reason === "region"
              ? "event.pick.regionUnsupported"
              : "event.pick.unavailable"
          )}
        </Empty>
      {:else if ranked.length === 0}
        <div class="h-40 animate-pulse bg-line" aria-busy="true"></div>
      {:else}
        <table
          class={["w-full border-collapse text-sm transition-opacity", loading && "opacity-60"]}
          aria-busy={loading}
        >
          <thead>
            <tr class="text-left text-xs text-muted">
              <th class="w-8 py-1 font-normal">#</th>
              <th class="py-1 font-normal">{text().t("event.pick.song")}</th>
              <th class="py-1 text-right font-normal">{text().t("event.pick.perPlay")}</th>
              <th class="py-1 pl-2 text-right font-normal"
                >{text().t(gap === null ? "event.pick.perHourSong" : "event.pick.perHour")}</th
              >
            </tr>
          </thead>
          <tbody>
            {#each ranked.slice(0, shown) as row, index (row.musicId)}
              <tr class="border-t border-line">
                <td
                  class={[
                    "py-2 font-mono text-xs font-black",
                    index === 0 ? "text-now" : "text-muted"
                  ]}>{index + 1}</td
                >
                <td class="py-1">
                  <LayerLink
                    href={`/music/${region}/${row.musicId}`}
                    class="flex min-h-10 min-w-0 items-center gap-2 hover:text-hi"
                  >
                    <span
                      class="h-7 w-1.5 shrink-0"
                      style:background={row.unit ? unitColorByCode[row.unit] : "var(--line2)"}
                      aria-hidden="true"
                    ></span>
                    <span class="flex min-w-0 flex-col">
                      <span class="truncate font-bold">{row.title}</span>
                      <span class="flex items-center gap-1.5 font-mono text-[11px] text-muted">
                        <span
                          class="px-1 font-bold text-white"
                          style:background={musicDifficultyColors[shownDifficulty]}
                          >{shownDifficulty.slice(0, 2).toUpperCase()}
                          {row.level === null
                            ? ""
                            : formatMusicLevel({ level: row.level, plus: row.plus })}</span
                        >
                        {formatDuration(row.musicTime)}
                      </span>
                    </span>
                  </LayerLink>
                </td>
                <td class="py-1 text-right font-mono">{fmt(row.pointsPerLive)}</td>
                <td class="relative py-1 pl-2 text-right font-mono font-bold">
                  <span
                    class={[
                      "absolute inset-y-2 right-0 opacity-20",
                      index === 0 ? "bg-now" : "bg-hi"
                    ]}
                    style:width="{topPerHour > 0 ? (row.perHour / topPerHour) * 100 : 0}%"
                    aria-hidden="true"
                  ></span>
                  <span class="relative">{fmt(row.perHour)}</span>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if ranked.length > shown}
          <Button variant="secondary" class="self-start" onclick={() => (shown += 40)}
            >{text().t("content.loadMore")}</Button
          >
        {/if}
      {/if}
    </Section>
  </div>

  <div class="flex flex-col gap-4">
    <Section title={text().t("event.pick.team")}>
      {#if team.length > 0}
        <ul class={[THUMB_ROW_OF_5, "gap-1.5"]}>
          {#each team as card (card.id)}
            <li class="flex flex-col gap-0.5">
              <LayerLink href={`/card/${region}/${card.id}`} class="block" title={card.prefix}>
                <CardThumb {card} {region} alt={card.prefix} />
              </LayerLink>
              <span class="truncate text-center font-mono text-[10px] text-muted"
                >+{card.bonus}%</span
              >
            </li>
          {/each}
        </ul>
      {/if}
      <p class="text-xs text-muted">
        {#if team.length === 0}
          {text().t(account.data.owned.length > 0 ? "event.pick.noTeam" : "event.pick.noOwned")}
        {:else if team.length < 5}
          {text().f("event.pick.teamShort", { count: team.length })}
        {:else}
          {text().f("event.pick.teamSummary", {
            bonus: teamBonus ?? 0,
            power: teamPower === null ? "—" : fmt(teamPower)
          })}
        {/if}
      </p>
      <button type="button" class={textLinkClass} onclick={() => setTab("bonus")}
        >{text().t("event.pick.change")} ›</button
      >
    </Section>

    <Section title={text().t("event.pick.goal")}>
      <div class="grid grid-cols-2 gap-2">
        <label class="flex flex-col gap-1 text-xs text-muted">
          {text().t("event.pick.current")}
          <input
            class={inputClass}
            type="number"
            inputmode="numeric"
            min="0"
            value={saved.current || ""}
            onchange={(e) => save({ current: readNumber(e) })}
          />
        </label>
        <label class="flex flex-col gap-1 text-xs text-muted">
          {text().t("event.pick.target")}
          <input
            class={inputClass}
            type="number"
            inputmode="numeric"
            min="0"
            value={saved.target || ""}
            onchange={(e) => save({ target: readNumber(e) })}
          />
        </label>
      </div>
      <div class="flex flex-wrap gap-1.5">
        {#each targetChips as chip (chip.value)}
          <Chip pressed={saved.target === chip.value} onclick={() => save({ target: chip.value })}
            >{chip.label}</Chip
          >
        {/each}
        {#await data.ranking then ranking}
          {#if ranking.status === "available"}
            {@const border = ranking.tiers.find((tier) => tier.rank === 1000)}
            {#if border}
              <Chip
                pressed={saved.target === border.score}
                onclick={() => save({ target: border.score })}>{text().t("event.pick.t1000")}</Chip
              >
            {/if}
          {/if}
        {/await}
      </div>
      <Segmented
        label={text().t("event.pick.objective")}
        options={[
          { value: "plays", label: text().t("event.pick.fewest") },
          { value: "time", label: text().t("event.pick.shortest") },
          { value: "overflow", label: text().t("event.pick.overflow") }
        ]}
        value={saved.objective}
        onchange={(value: PlannerInput["objective"]) => save({ objective: value })}
      />

      <div class="flex flex-col gap-2 border border-line bg-surf p-3" aria-live="polite">
        {#if need === 0}
          <p class="text-sm text-muted">{text().t("event.pick.enterGoal")}</p>
        {:else if plan === null}
          <p class="text-sm text-muted">{text().t("event.pick.needTable")}</p>
        {:else if plan.status === "unavailable"}
          <p class="text-sm text-muted">
            {text().t(plan.reason === "needs-time" ? "event.pick.needsGap" : "event.pick.noPlan")}
          </p>
        {:else}
          <ul class="flex flex-col gap-1">
            {#each plan.items as item (item.key)}
              <li class="flex items-baseline justify-between gap-2">
                <span class="min-w-0 truncate font-bold"
                  >{titles.get(item.key)?.title ?? item.key}</span
                >
                <span class="shrink-0 font-mono text-sm font-black"
                  >{text().f("event.pick.times", { count: item.plays })}</span
                >
              </li>
            {/each}
          </ul>
          <p class="font-mono text-xs text-muted">
            {text().f("event.pick.planLine", {
              plays: plan.plays,
              total: fmt(plan.total),
              over: fmt(plan.overshoot)
            })}
          </p>
          {#if planHours !== null}
            <p class="font-mono text-xs text-muted">
              {text().f("event.pick.planHours", { hours: planHours.toFixed(1) })}
            </p>
            {#if hoursLeft !== null}
              {@const fits = planHours <= hoursLeft}
              <div class="relative h-1.5 bg-line" aria-hidden="true">
                <span
                  class={["absolute inset-y-0 left-0", fits ? "bg-hi" : "bg-now"]}
                  style:width="{Math.min(100, (planHours / Math.max(hoursLeft, planHours)) * 100)}%"
                ></span>
              </div>
              <p class={["text-sm font-bold", fits ? "text-hi" : "text-now"]}>
                {fits
                  ? text().f("event.pick.fits", { hours: (hoursLeft - planHours).toFixed(1) })
                  : text().f("event.pick.overTime", { hours: (planHours - hoursLeft).toFixed(1) })}
              </p>
            {/if}
          {:else}
            <p class="text-xs text-muted">{text().t("event.pick.gapForTime")}</p>
          {/if}
        {/if}
      </div>
    </Section>
    <p class="text-xs text-muted">{text().t("event.pick.note")}</p>
  </div>
</div>
