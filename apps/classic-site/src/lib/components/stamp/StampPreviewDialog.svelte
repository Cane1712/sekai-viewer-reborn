<script lang="ts">
  import { Dialog } from "@platform/ui-classic";
  import { getStampImageURL } from "#content/lib/assets/index.js";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import {
    getStampCharacters,
    getStampDisplayName,
    type StampItem
  } from "#content/lib/domain/stamp.js";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import { characterIconURL } from "#classic/components/classic/filter-icons.js";

  type Props = {
    open?: boolean;
    stamp: StampItem | null;
    region: SupportedRegion;
    characters: readonly MissionCharacterOption[];
    /** The character's name as the page shows it (content translation mode). */
    characterName?: (character: MissionCharacterOption) => string;
    t: (key: string) => string;
  };

  let {
    open = $bindable(false),
    stamp,
    region,
    characters,
    characterName = (character) => character.name,
    t
  }: Props = $props();

  const webp = $derived(stamp ? getStampImageURL(stamp.assetbundleName, region) : null);
  const png = $derived(webp ? webp.replace(/\.webp$/, ".png") : null);
  const name = $derived(stamp ? getStampDisplayName(stamp.name) : "");
  const stampCharacters = $derived(stamp ? getStampCharacters(stamp.characterIds, characters) : []);
  let failed = $state(false);
  $effect.pre(() => {
    void webp;
    failed = false;
  });
</script>

<Dialog bind:open title={name} maxWidth="sm" fullWidth onclose={() => (open = false)}>
  {#if stamp}
    <div class="flex justify-center">
      {#if webp && !failed}
        <img
          src={webp}
          alt={name}
          class="block size-auto max-h-[60dvh] max-w-full object-contain"
          onerror={() => (failed = true)}
        />
      {:else}
        <p class="cv-body2 cv-text-secondary">{t("imageUnavailable")}</p>
      {/if}
    </div>
    <GridOut>
      <DetailRow label={t("stamp.previewName")} value={name} />
      {#if stampCharacters.length > 0}
        <DetailRow label={t("stamp.previewCharacters")} wrap divider={!!stamp.description}>
          <span class="flex flex-wrap items-center justify-end gap-2">
            {#each stampCharacters as character (character.id)}
              {@const icon = characterIconURL(character.id)}
              <span class="inline-flex items-center gap-1">
                {#if icon}
                  <img src={icon} alt="" class="size-6" />
                {/if}
                <span class="cv-body2">{characterName(character)}</span>
              </span>
            {/each}
          </span>
        </DetailRow>
      {/if}
      {#if stamp.description}
        <DetailRow label={t("stamp.previewObtain")} wrap divider={false}>
          <span class="block whitespace-pre-line">{stamp.description}</span>
        </DetailRow>
      {/if}
    </GridOut>
  {/if}
  {#snippet actions()}
    {#if webp}
      <a class="cv-button cv-button--primary" href={webp} target="_blank" rel="noopener"
        >{t("stamp.previewOpenInNewWindow")}</a
      >
    {/if}
    {#if png}
      <a class="cv-button cv-button--primary" href={png} download>
        {t("stamp.previewDownload")} (PNG)
      </a>
    {/if}
    <button type="button" class="cv-button cv-button--primary" onclick={() => (open = false)}
      >{t("shared.action.close")}</button
    >
  {/snippet}
</Dialog>
