<script lang="ts">
  import CharactersView from "#lib/views/characters/CharactersView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<CharactersView {data} />
