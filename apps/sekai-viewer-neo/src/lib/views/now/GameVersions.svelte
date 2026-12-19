<script lang="ts">
  // Now › Game versions: each server's app, data and asset versions; the server in view first
  // and marked.
  import type { Region } from "@platform/sekai-domain";
  import Section from "#lib/components/content/Section.svelte";
  import { useText } from "#lib/i18n/context.js";
  import type { GameVersion } from "#lib/server/loaders/now-extras.js";

  let { versions, region }: { versions: Promise<readonly GameVersion[] | null>; region: Region } =
    $props();
  const text = useText();
  const ordered = (rows: readonly GameVersion[]): GameVersion[] => [
    ...rows.filter((row) => row.region === region),
    ...rows.filter((row) => row.region !== region)
  ];
</script>

{#await versions}
  <Section title={text().t("now.versions.title")}>
    <div class="lanes h-40 border border-line bg-surf" aria-busy="true"></div>
  </Section>
{:then rows}
  {#if rows}
    <Section title={text().t("now.versions.title")}>
      <div class="overflow-x-auto border border-line bg-surf">
        <table class="w-full font-mono text-xs">
          <thead class="text-muted">
            <tr>
              <th scope="col" class="px-3 py-2 text-left font-normal"
                ><span class="sr-only">{text().t("now.versions.server")}</span></th
              >
              <th scope="col" class="px-3 py-2 text-left font-normal"
                >{text().t("now.versions.app")}</th
              >
              <th scope="col" class="px-3 py-2 text-left font-normal"
                >{text().t("now.versions.data")}</th
              >
              <th scope="col" class="px-3 py-2 text-left font-normal"
                >{text().t("now.versions.asset")}</th
              >
            </tr>
          </thead>
          <tbody>
            {#each ordered(rows) as row (row.region)}
              <tr class={["border-t border-line", row.region === region && "text-hi"]}>
                <th scope="row" class="px-3 py-2 text-left font-bold">{row.region.toUpperCase()}</th
                >
                <td class="px-3 py-2">{row.app ?? "—"}</td>
                <td class="px-3 py-2">{row.data ?? "—"}</td>
                <td class="px-3 py-2">{row.asset ?? "—"}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </Section>
  {/if}
{/await}
