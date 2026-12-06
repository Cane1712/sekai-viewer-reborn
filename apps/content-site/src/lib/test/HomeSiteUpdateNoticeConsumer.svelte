<script lang="ts">
  import { getHomeSiteUpdateNotice } from "#lib/home-site-update-notice.js";

  // Stands in for the home page: it renders the layout's notice the same way.
  const getNotice = getHomeSiteUpdateNotice();
  const notice = $derived(getNotice());
</script>

<div data-test-page>
  {#if notice}
    {@render notice()}
  {/if}
</div>
