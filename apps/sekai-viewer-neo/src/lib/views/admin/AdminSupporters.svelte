<script lang="ts">
  // The public supporters on the admin page, with those hidden.
  import { onMount } from "svelte";
  import { adminApi, type AdminSupporter } from "#lib/admin/admin-api.js";
  import Empty from "#lib/components/content/Empty.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import { useText } from "#lib/i18n/context.js";
  import RetryRow from "#lib/views/account/RetryRow.svelte";
  import SupporterRow from "./SupporterRow.svelte";

  const text = useText();
  let people = $state.raw<readonly AdminSupporter[] | null>(null);
  let failed = $state(false);
  let asked = 0;
  const load = async (): Promise<void> => {
    const turn = ++asked;
    failed = false;
    try {
      const read = await adminApi.supporters();
      if (turn === asked) people = read;
    } catch {
      if (turn === asked) failed = true;
    }
  };
  onMount(() => void load());

  /** Shows a change at once; the list read next has the rest, such as who hid themselves too. */
  const changed = (key: string, hidden: boolean): void => {
    people =
      people?.map((each) =>
        each.key === key ? { ...each, hidden: hidden ? "owner" : null } : each
      ) ?? null;
    void load();
  };
</script>

{#if failed}
  <RowList as="div"><RetryRow onclick={load} /></RowList>
{/if}
{#if people === null}
  {#if !failed}<div class="lanes h-14 border border-line bg-surf" aria-busy="true"></div>{/if}
{:else if people.length === 0}
  <Empty>{text().t("admin.supporters.none")}</Empty>
{:else}
  <RowList>
    {#each people as person (person.key)}
      <SupporterRow {person} onchanged={(hidden) => changed(person.key, hidden)} onstale={load} />
    {/each}
  </RowList>
{/if}
