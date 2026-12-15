<!-- Shown only when the classic layout itself failed to load, so there is no shell and no
     loaded dictionary: the bundled English is used. -->
<script lang="ts">
  import "../app.css";
  import RouteError from "#classic/components/RouteError.svelte";
  import { createClassicTranslator, getEnglishMessages } from "#classic/i18n/runtime.js";

  const t = createClassicTranslator(getEnglishMessages("/"));
</script>

<RouteError {t} />
