<script lang="ts">
  // A supporter's name with the icons of the sites they support at, never an icon alone on a line.
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import type { OneOffSupporter } from "#lib/supporters.js";
  import { siteIcons } from "./site-icons.js";
  import { siteName } from "./site-name.js";

  let { person, size = 13 }: { person: OneOffSupporter; size?: number } = $props();
  const text = useText();
</script>

<!-- A word joiner and a no-break space hold each icon to the name. -->
<span class="min-w-0 wrap-anywhere"
  >{person.name}{#each person.sites as site (site)}<span class="whitespace-nowrap text-muted"
      >&#8288;&nbsp;<Icon icon={siteIcons[site]} {size} class="inline align-[-2px]" /><span
        class="sr-only">{siteName(site, text())}</span
      ></span
    >{/each}</span
>
