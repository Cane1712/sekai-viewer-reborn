<!-- Shown once per site version to returning visitors; a first visit only records the version.
     Uses the Reborn skin's storage key, so a notice read in one skin is read in the other. -->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { onMount } from "svelte";
  import SiteUpdateNotice from "#content/lib/components/SiteUpdateNotice.svelte";
  import { readSeenSiteVersion, writeSeenSiteVersion } from "#content/lib/onboarding.js";
  import { getSiteUpdateForVersion, resolveSiteVersion } from "#content/lib/site-updates.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  type Props = {
    /** The running version (`data.siteVersion` of the root layout). */
    siteVersion: unknown;
    /** False while another prompt (a new deployment) has the place. */
    enabled?: boolean;
  };

  let { siteVersion, enabled = true }: Props = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const version = $derived(resolveSiteVersion(siteVersion));
  const update = $derived(getSiteUpdateForVersion(version));

  // Known only in the browser; the server render shows nothing, so every visitor's page is
  // the same.
  let seen = $state<string | null | undefined>(undefined);
  onMount(() => {
    seen = readSeenSiteVersion();
    if (seen === null) markSeen();
  });

  const markSeen = (): void => {
    writeSeenSiteVersion(version);
    seen = version;
  };
  const readNotes = (): void => {
    markSeen();
    void goto(resolve("/(classic)/updates"));
  };

  const visible = $derived(enabled && seen !== undefined && seen !== version);
</script>

{#if visible}
  <div class="pb-4">
    <SiteUpdateNotice
      {version}
      title={t("updates.notice.title")}
      message={t(update.summaryKey)}
      actionLabel={t("updates.notice.readLabel")}
      dismissLabel={t("updates.notice.dismissLabel")}
      onRead={readNotes}
      onDismiss={markSeen}
    />
  </div>
{/if}
