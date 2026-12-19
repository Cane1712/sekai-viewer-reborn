<!-- A Kizuna title's dialog. The rank rewards are fetched when the dialog opens. -->
<script lang="ts" module>
  import type { MissionResourceBoxDetail } from "#content/lib/domain/mission.js";

  export type BondsHonorDialogLabels = {
    id: string;
    title: string;
    rarity: string;
    availableWords: string;
    level: string;
    description: string;
    bondsRank: string;
    rewards: string;
    cutInVoice: string;
    loading: string;
    error: string;
    /** The level and rank steppers' minus and plus buttons. */
    decrease?: string;
    increase?: string;
    imageUnavailable: string;
    /** The display options: the word, the Virtual Singer outfit, swap. */
    word?: string;
    outfit?: string;
    swapSides?: string;
    audio?: { play: string; stop: string; download: string };
    rarityOf: (rarity: string) => string;
    resourceOf: (
      detail: Pick<MissionResourceBoxDetail, "resourceType"> & { resourceName?: string | null }
    ) => string;
  };
</script>

<script lang="ts">
  import { resolve } from "$app/paths";
  import type { HonorDegreeAssetResolver } from "@platform/ui-shell";
  import { Dialog, Radio, Select, Switch } from "@platform/ui-classic";
  import AudioPlayButton from "#classic/components/classic/AudioPlayButton.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import ResourceBox from "#classic/components/classic/ResourceBox.svelte";
  import { getRemoteAssetEndpointURL } from "#content/lib/assets/index.js";
  import {
    defaultBondsHonorView,
    type BondsHonor,
    type BondsHonorView,
    type BondsHonorViewData
  } from "#content/lib/domain/honor.js";
  import { formatUnitFallbackLabel } from "#content/lib/domain/unit-profile.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import {
    getBondsHonorPartnerUnit,
    hasBondsHonorOutfitOption,
    toCatalogueBondsHonorDegree
  } from "#content/lib/honor-degree.js";
  import HonorArtwork from "./HonorArtwork.svelte";
  import LevelNumberInput from "./LevelNumberInput.svelte";

  type RankReward = {
    id: number;
    rank: number;
    bondsRewardType: string | null;
    description: string | null;
    rewards: MissionResourceBoxDetail[];
    cutInVoices?: string[];
  };

  type Props = {
    open: boolean;
    honor: BondsHonor | null;
    region: SupportedRegion;
    resolveAsset: HonorDegreeAssetResolver;
    labels: BondsHonorDialogLabels;
    /** Unit data for the Virtual Singer outfit option; the option is left out without it. */
    viewData?: BondsHonorViewData | null;
  };

  let {
    open = $bindable(false),
    honor,
    region,
    resolveAsset,
    labels,
    viewData = null
  }: Props = $props();

  // A new title starts from the default view.
  let view = $state<BondsHonorView>({ ...defaultBondsHonorView });
  const partnerUnit = $derived(honor ? getBondsHonorPartnerUnit(honor) : null);
  const outfitOption = $derived(
    honor && viewData && partnerUnit && hasBondsHonorOutfitOption(honor) ? partnerUnit : null
  );
  const unitName = (unit: string): string =>
    viewData?.unitNames[unit] ?? formatUnitFallbackLabel(unit);
  // Cut-in voices come from the JP bucket.
  const cutInVoiceURL = (name: string): string =>
    getRemoteAssetEndpointURL(`live/voice/cutin/${name}/${name}.mp3`, "jp");

  const levels = $derived(
    (honor?.levels ?? [])
      .filter(
        (level): level is { level: number; description: string | null } =>
          typeof level.level === "number"
      )
      .sort((left, right) => left.level - right.level)
  );
  let level = $state(1);
  let rank = $state(0);
  let rewards = $state<{ status: "loading" | "ready" | "error"; items: RankReward[] }>({
    status: "loading",
    items: []
  });

  // A low title covers the ranks up to 29, the others rank 30 and up.
  const ranks = $derived(
    rewards.items.filter((reward) =>
      honor?.honorRarity === "low" ? reward.rank <= 29 : reward.rank >= 30
    )
  );
  const levelData = $derived(levels.find((entry) => entry.level === level));
  const reward = $derived(ranks.find((entry) => entry.rank === rank));
  // A low title steps from its first reward rank to 29, the others from 30 to the last reward
  // rank. A rank without a reward shows an empty description.
  const rankMin = $derived(
    honor?.honorRarity === "low" ? (ranks[0]?.rank ?? 1) : Math.min(30, ranks[0]?.rank ?? 30)
  );
  const rankMax = $derived(
    honor?.honorRarity === "low" ? 29 : (ranks[ranks.length - 1]?.rank ?? rankMin)
  );
  // The word image alone.
  const wordImageURL = (assetBundleName: string | null | undefined): string | null =>
    assetBundleName
      ? getRemoteAssetEndpointURL(`bonds_honor/word/${assetBundleName}_01.webp`, region)
      : null;

  // A new title starts at its first level and rank.
  $effect(() => {
    const current = honor;
    if (!current) return;
    view = { ...defaultBondsHonorView };
    level = levels[0]?.level ?? 1;
    rank = 0;
    rewards = { status: "loading", items: [] };
    let active = true;
    void fetch(
      resolve("/(classic)/honors/[region]/bonds-rewards/[groupId]", {
        region,
        groupId: String(current.bondsGroupId)
      })
    )
      .then(async (response) => {
        if (!response.ok) throw new Error("Kizuna rank rewards request failed.");
        return ((await response.json()) as { items: RankReward[] }).items;
      })
      .then((items) => {
        if (!active) return;
        rewards = { status: "ready", items };
        const first = items.find((entry) =>
          current.honorRarity === "low" ? entry.rank <= 29 : entry.rank >= 30
        );
        rank = first?.rank ?? 0;
      })
      .catch(() => {
        if (active) rewards = { status: "error", items: [] };
      });
    return () => {
      active = false;
    };
  });
</script>

<Dialog bind:open ariaLabel={honor?.name ?? labels.title} maxWidth="sm" fullWidth>
  {#if honor}
    <div class="mb-2 flex justify-center">
      <HonorArtwork
        degree={toCatalogueBondsHonorDegree(honor, view, viewData)}
        {region}
        {resolveAsset}
        label={honor.name ?? ""}
        imageUnavailableLabel={labels.imageUnavailable}
      />
    </div>
    <GridOut>
      {#if labels.word && honor.words.length > 1}
        <DetailRow label={labels.word}>
          <Select
            size="small"
            label={labels.word}
            value={String(view.wordId ?? honor.words[0]?.id ?? "")}
            options={honor.words.map((word) => ({
              value: String(word.id),
              label: word.name ?? word.assetBundleName ?? String(word.id)
            }))}
            onchange={(value) => (view = { ...view, wordId: Number(value) })}
          />
        </DetailRow>
      {/if}
      {#if labels.outfit && outfitOption}
        <DetailRow label={labels.outfit}>
          <span class="flex flex-wrap justify-end" role="radiogroup" aria-label={labels.outfit}>
            <Radio
              name="bonds-outfit"
              value="default"
              checked={!view.unitVirtualSinger}
              label={unitName("piapro")}
              onchange={() => (view = { ...view, unitVirtualSinger: false })}
            />
            <Radio
              name="bonds-outfit"
              value="unit"
              checked={view.unitVirtualSinger}
              label={unitName(outfitOption)}
              onchange={() => (view = { ...view, unitVirtualSinger: true })}
            />
          </span>
        </DetailRow>
      {/if}
      {#if labels.swapSides}
        <DetailRow label={labels.swapSides}>
          <Switch
            ariaLabel={labels.swapSides}
            checked={view.reverse}
            onchange={(checked) => (view = { ...view, reverse: checked })}
          />
        </DetailRow>
      {/if}
      <DetailRow label={labels.id} value={honor.id} />
      <DetailRow label={labels.title}>
        <ContentTrans
          original={honor.name ?? ""}
          contentKey={honor.name ? `honor_name:${honor.name}` : undefined}
          align="right"
        />
      </DetailRow>
      {#if honor.honorRarity}
        <DetailRow label={labels.rarity} value={labels.rarityOf(honor.honorRarity)} />
      {/if}
      <DetailRow label={labels.availableWords}>
        <!-- The screen width lets the value column take the row's free width (it shrinks back
             to it). -->
        <span class="flex w-screen max-w-full flex-col items-end">
          {#each honor.words as word (word.id)}
            {@const src = wordImageURL(word.assetBundleName)}
            {#if src}
              <span class="block w-10/12 md:w-8/12 lg:w-6/12 xl:w-4/12">
                <img
                  {src}
                  alt={word.name ?? ""}
                  title={word.name ?? undefined}
                  class="block w-full object-contain"
                  loading="lazy"
                  decoding="async"
                />
              </span>
            {/if}
          {/each}
        </span>
      </DetailRow>
      {#if levels.length > 0}
        <DetailRow label={labels.level}>
          <LevelNumberInput
            value={level}
            min={levels[0]?.level ?? 1}
            max={levels[levels.length - 1]?.level ?? 1}
            label={labels.level}
            decreaseLabel={labels.decrease ?? "-"}
            increaseLabel={labels.increase ?? "+"}
            onchange={(next) => (level = next)}
          />
        </DetailRow>
        <DetailRow label={labels.description}>
          <span class="block text-right">{levelData?.description ?? ""}</span>
        </DetailRow>
      {/if}
      {#if rewards.status === "loading"}
        <DetailRow label={labels.bondsRank} value={labels.loading} />
      {:else if rewards.status === "error"}
        <DetailRow label={labels.bondsRank} value={labels.error} />
      {:else if ranks.length > 0}
        <DetailRow label={labels.bondsRank}>
          <LevelNumberInput
            value={rank}
            min={rankMin}
            max={rankMax}
            label={labels.bondsRank}
            decreaseLabel={labels.decrease ?? "-"}
            increaseLabel={labels.increase ?? "+"}
            onchange={(next) => (rank = next)}
          />
        </DetailRow>
        <DetailRow label={labels.description}>
          <span class="block text-right">{reward?.description ?? ""}</span>
        </DetailRow>
        <DetailRow label={labels.rewards} divider={false}>
          {#if reward?.bondsRewardType === "cut_in_voice"}
            {#if labels.audio && reward.cutInVoices && reward.cutInVoices.length > 0}
              <span
                class="flex flex-wrap justify-end gap-x-8 gap-y-4"
                aria-label={labels.cutInVoice}
              >
                {#each reward.cutInVoices as name, index (`${index}-${name}`)}
                  <AudioPlayButton url={cutInVoiceURL(name)} labels={labels.audio} />
                {/each}
              </span>
            {:else}
              <span>{labels.cutInVoice}</span>
            {/if}
          {:else if reward}
            <ResourceBox
              details={reward.rewards}
              {region}
              labelOf={labels.resourceOf}
              justifyContent="flex-end"
            />
          {/if}
        </DetailRow>
      {/if}
    </GridOut>
  {/if}
</Dialog>
