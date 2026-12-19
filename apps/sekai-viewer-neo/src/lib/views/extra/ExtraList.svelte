<script lang="ts">
  // One of the Library's MySekai, missions or news tabs, from `fetchExtraPage`'s data.
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import MissionsList from "../missions/MissionsList.svelte";
  import FixturesList from "../mysekai/FixturesList.svelte";
  import FramesList from "../mysekai/FramesList.svelte";
  import MaterialsList from "../mysekai/MaterialsList.svelte";
  import ShopList from "../mysekai/ShopList.svelte";
  import SoundtracksList from "../mysekai/SoundtracksList.svelte";
  import NewsList from "../news/NewsList.svelte";

  let { data }: { data: ExtraPageData } = $props();
</script>

{#if data.cat === "fixtures"}
  <FixturesList {data} />
{:else if data.cat === "materials"}
  <MaterialsList {data} />
{:else if data.cat === "frames"}
  <FramesList {data} />
{:else if data.cat === "shop"}
  <ShopList {data} />
{:else if data.cat === "soundtracks"}
  <SoundtracksList {data} />
{:else if data.cat === "missions"}
  <MissionsList {data} />
{:else}
  <NewsList {data} />
{/if}
