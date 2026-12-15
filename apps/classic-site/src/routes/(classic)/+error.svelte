<script lang="ts">
  import RouteError from "#classic/components/RouteError.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  const text = getClassicText();
</script>

<RouteError t={text.t} />
