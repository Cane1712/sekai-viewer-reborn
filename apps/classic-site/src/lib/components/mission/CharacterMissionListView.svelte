<!-- Mission > Character. The choice lives in the URL; the server loads every target of the chosen
     mission. -->
<script lang="ts">
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { Select } from "@platform/ui-classic";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import type { ClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicLocalList } from "#classic/components/classic/list-controller.svelte.js";
  import type {
    MissionCharacterOption,
    MissionParameterGroupLevel
  } from "#content/lib/domain/mission.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { characterNameText } from "#classic/content-translation.svelte.js";
  import type { I18nTranslator as ContentSiteTranslator } from "@platform/i18n-runtime";
  import type { CharacterMissionView } from "#classic/server/mission-classic.js";
  import CharacterMissionTile from "./CharacterMissionTile.svelte";
  import { createRewardLabel } from "./reward-label.js";
  import {
    formatMissionSentence,
    humanizeMissionType,
    toCharacterMissionSearchParams,
    type CharacterMissionQuery
  } from "#classic/mission-query.js";

  type Props = {
    region: SupportedRegion;
    query: CharacterMissionQuery;
    characters: Promise<MissionCharacterOption[] | null> | MissionCharacterOption[] | null;
    view: Promise<CharacterMissionView | null> | CharacterMissionView | null;
    t: ContentSiteTranslator;
    labels: ClassicLabels;
  };

  let { region, query, characters, view, t, labels }: Props = $props();

  let characterList = $state<MissionCharacterOption[]>([]);
  let current = $state.raw<CharacterMissionView | null>(null);
  $effect(() => {
    let active = true;
    void Promise.resolve(characters).then((items) => {
      if (active) characterList = items ?? [];
    });
    void Promise.resolve(view).then(
      (value) => {
        if (active) current = value;
      },
      () => {}
    );
    return () => {
      active = false;
    };
  });

  const list = new ClassicLocalList<MissionParameterGroupLevel>({
    source: () => Promise.resolve(view).then((value) => value?.levels ?? null)
  });

  const characterId = $derived(current?.characterId ?? query.character ?? 1);
  const characterNameById = $derived(
    new Map(characterList.map((character) => [character.id, character.name]))
  );
  const navigate = (next: CharacterMissionQuery): void => {
    void goto(
      `${resolve("/(classic)/missions/[region]", { region })}?${toCharacterMissionSearchParams(next)}`,
      { reset: false }
    );
  };

  const typeLabel = (type: string): string => {
    const key = `mission.type.${type}`;
    const label = t(key);
    return label === key ? humanizeMissionType(type) : label;
  };
  const characterOptions = $derived(
    characterList.map((character) => ({
      value: String(character.id),
      label: characterNameText(character.id, character.name)
    }))
  );
  const typeOptions = $derived(
    (current?.types ?? []).map((type) => ({ value: type, label: typeLabel(type) }))
  );
  const formatNumber = (value: number): string => value.toLocaleString();
  const rewardLabel = $derived(createRewardLabel(t));
  const levelDetails = (level: MissionParameterGroupLevel): string[] => [
    ...(level.exp ? [t("mission.levelExp").replace("{count}", formatNumber(level.exp))] : []),
    ...(level.reward?.resourceType
      ? [
          level.reward.resourceQuantity === null
            ? rewardLabel({ resourceType: level.reward.resourceType })
            : `${rewardLabel({ resourceType: level.reward.resourceType })} ×${formatNumber(level.reward.resourceQuantity)}`
        ]
      : [])
  ];
</script>

<ClassicPage
  title={t("mission.pageTitle.characterMissionV2s")}
  documentTitle={t("mission.pageTitle.characterMissionV2s")}
  maxWidth="md"
>
  <div class="mb-4 grid grid-cols-12 justify-center gap-2 md:flex">
    <div class="col-span-12 md:w-1/3">
      <Select
        value={String(characterId)}
        options={characterOptions}
        label={t("mission.field.characterName")}
        notched={false}
        fullWidth
        onchange={(value) => navigate({ character: Number(value), type: current?.type ?? null })}
      />
    </div>
    <div class="col-span-12 md:w-1/3">
      <Select
        value={current?.type ?? query.type ?? ""}
        options={typeOptions}
        label={t("mission.field.missionType")}
        notched={false}
        fullWidth
        onchange={(type) => navigate({ character: characterId, type })}
      />
    </div>
  </div>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(level) => level.seq ?? 0}
    columns={{ xs: 12 }}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("mission.empty")}
    ariaLabel={t("mission.results")}
  >
    {#snippet item(level)}
      <CharacterMissionTile
        seq={level.seq ?? ""}
        sentence={formatMissionSentence(current?.sentence ?? "", level.requirement, formatNumber)}
        contentKey={current?.type ? `character_mission:${current.type}` : undefined}
        values={{
          name: characterNameText(characterId, characterNameById.get(characterId) ?? ""),
          count: level.requirement ?? ""
        }}
        details={levelDetails(level)}
        anchorKey={String(level.seq ?? 0)}
      />
    {/snippet}
    {#snippet placeholder()}
      <div class="cv-card">
        <div class="cv-card-content">
          <span class="cv-skeleton cv-skeleton--text cv-subtitle1 block w-[90%]"></span>
        </div>
      </div>
    {/snippet}
  </ClassicListGrid>
</ClassicPage>
