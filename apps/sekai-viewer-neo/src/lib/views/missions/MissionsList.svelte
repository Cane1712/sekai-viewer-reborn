<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  import ListCount from "#lib/components/content/ListCount.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  // Library › Missions: normal missions, one character's missions (level ladders) or story
  // missions (read N episodes), each with its rewards.
  import {
    missionFamilies,
    rewardIconPath,
    type Mission,
    type RewardItem
  } from "@platform/sekai-domain";
  import { untrack } from "svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { assets } from "#lib/data/assets.js";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import CharacterPicker from "../characters/CharacterPicker.svelte";
  import ShowMore from "../library/ShowMore.svelte";
  import { MoreList } from "../library/more-list.svelte.js";
  import {
    extraHref,
    extraMoreHref,
    parseExtraQuery,
    type MissionQuery
  } from "../extra/extra-query.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "missions" }> } = $props();
  const text = useText();

  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending?.searchParams.get("cat") === "missions"
      ? (parseExtraQuery("missions", pending.searchParams) as MissionQuery)
      : data.query
  );
  const go = (change: Partial<MissionQuery>): void =>
    navigate(extraHref({ ...query, ...change, page: 1 }), { replace: true, reset: false });
  // Character missions always show one character: tapping the current one keeps it.
  const pickCharacter = (id: number): void => {
    if (id !== query.character) go({ character: id });
  };

  const list = new MoreList<Mission>(
    untrack(() => data.page),
    () => ""
  );
  $effect.pre(() => {
    const current = data.query;
    const region = data.region;
    list.reset(data.page, (page) => extraMoreHref(current, page, region));
  });

  const familyLabels = {
    normalMissions: { labelKey: "missions.family.normal" },
    characterMissionV2s: { labelKey: "missions.family.character" },
    storyMissions: { labelKey: "missions.family.story" }
  } as const;
  const rewardLabels: Readonly<Record<string, { readonly labelKey: string }>> = {
    coin: { labelKey: "missions.reward.coin" },
    jewel: { labelKey: "missions.reward.jewel" },
    paid_jewel: { labelKey: "missions.reward.jewel" },
    virtual_coin: { labelKey: "missions.reward.virtual_coin" },
    live_point: { labelKey: "missions.reward.live_point" }
  };
  const rewardName = (item: RewardItem): string =>
    item.name ??
    (rewardLabels[item.resourceType]
      ? text().t(rewardLabels[item.resourceType].labelKey)
      : text().t("missions.reward.item"));
  const rewardIcon = (item: RewardItem): string | null => {
    const icon = rewardIconPath(item);
    return icon ? assets.url("jp", icon.path) : null;
  };
  const number = (value: number): string => formatNumber(value, text().locale);
  const target = (mission: Mission): string =>
    mission.family === "storyMissions"
      ? text().f("missions.story.target", { count: mission.requirement ?? 0 })
      : (mission.sentence ?? text().f("missions.unnamed", { id: mission.id }));
</script>

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-2">
    <div class="flex flex-wrap gap-1.5" role="group" aria-label={text().t("missions.family")}>
      {#each missionFamilies as family (family)}
        <Chip pressed={query.family === family} onclick={() => go({ family })}
          >{text().t(familyLabels[family].labelKey)}</Chip
        >
      {/each}
    </div>
    <ListCount>{text().f("missions.count", { count: list.total })}</ListCount>
  </div>
  {#if query.family === "characterMissionV2s"}
    <!-- One character at a time: a scrolling strip on phones, the unit groups wrapping wider. -->
    <div class="-mx-4 overflow-hidden px-4 sm:hidden">
      <CharacterPicker
        label={text().t("missions.character")}
        selected={[query.character]}
        ontoggle={pickCharacter}
        layout="strip"
        size={36}
      />
    </div>
    <div class="max-sm:hidden">
      <CharacterPicker
        label={text().t("missions.character")}
        selected={[query.character]}
        ontoggle={pickCharacter}
        layout="wrap"
        size={32}
      />
    </div>
  {/if}

  <div data-results class="flex flex-col gap-3">
    {#if list.items.length === 0}
      <Empty>
        {text().t("content.empty")}
      </Empty>
    {:else}
      <RowList>
        {#each list.items as mission (mission.id)}
          <li
            class="flex flex-col gap-1.5 bg-surf px-4 py-2.5 sm:flex-row sm:items-center sm:gap-4"
          >
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="font-bold text-pretty">{target(mission)}</span>
              {#if mission.levels}
                <span class="font-mono text-xs text-muted"
                  >{text().f("missions.levels", {
                    count: mission.levels.total,
                    first: number(mission.levels.first?.requirement ?? 0),
                    last: number(mission.levels.last?.requirement ?? 0)
                  })}</span
                >
              {/if}
            </span>
            {#if mission.rewards.length > 0}
              <ul
                class="flex shrink-0 flex-wrap gap-x-3 gap-y-1 sm:max-w-[50%] sm:justify-end"
                aria-label={text().t("missions.rewards")}
              >
                {#each mission.rewards as item, index (index)}
                  {@const icon = rewardIcon(item)}
                  <li class="flex min-w-0 items-center gap-1.5 text-sm">
                    {#if icon}<img
                        src={icon}
                        alt=""
                        class="size-6 object-contain"
                        loading="lazy"
                      />{/if}
                    <span class="truncate">{rewardName(item)}</span>
                    <span class="font-mono text-xs text-muted">×{number(item.quantity)}</span>
                  </li>
                {/each}
              </ul>
            {/if}
          </li>
        {/each}
      </RowList>
    {/if}
    <ShowMore {list} />
  </div>
</div>
