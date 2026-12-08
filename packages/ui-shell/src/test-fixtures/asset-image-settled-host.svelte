<script lang="ts">
  import AssetImage from "../asset-image.svelte";

  let { src, interactive = false }: { src: string; interactive?: boolean } = $props();
  let settled = $state<boolean | undefined>(undefined);
</script>

<AssetImage {src} alt="Art" {interactive} bind:settled />
<output>{settled ? "settled" : "pending"}</output>
