<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  // Me › Settings: the server, spoilers and the way to every setting.
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import Icon from "#lib/components/Icon.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import Switch from "#lib/components/Switch.svelte";
  import { account } from "#lib/account/account.svelte.js";
  import AccountRow from "#lib/views/account/AccountRow.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { hit } from "#lib/motion/hit.js";
  import { regions } from "#lib/prefs/prefs.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { regionInView, setRegion, setShowUnreleased } from "#lib/prefs/region.js";

  const text = useText();
</script>

<Section title={text().t("settings.title")}>
  <RowList as="div">
    {#if account.enabled}
      <AccountRow />
    {/if}
    <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
      <span class="text-sm font-bold">{text().t("settings.server")}</span>
      <Segmented
        label={text().t("settings.server")}
        mono
        options={regions.map((region) => ({ value: region, label: region.toUpperCase() }))}
        value={regionInView()}
        onchange={setRegion}
      />
    </div>
    <Switch
      label={text().t("settings.spoilers.show")}
      checked={prefs.current.showUnreleased}
      onchange={setShowUnreleased}
    />
    <button
      type="button"
      class="press flex min-h-14 w-full items-center gap-3 bg-surf px-3 py-2 text-left hover:text-hi"
      use:hit
      onclick={() => openLayer("settings")}
    >
      <span class="min-w-0 flex-1 text-sm font-bold">{text().t("me.settings.all")}</span>
      <Icon icon={chevronRight} class="text-muted" />
    </button>
  </RowList>
</Section>
