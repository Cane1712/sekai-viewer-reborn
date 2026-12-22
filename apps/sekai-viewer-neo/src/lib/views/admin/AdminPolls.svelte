<script lang="ts">
  // The polls on the admin page: each opens its form in place, a new one at the top.
  import { onMount, tick } from "svelte";
  import { adminApi } from "#lib/admin/admin-api.js";
  import Button from "#lib/components/content/Button.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import { formatDateTime } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { pollText, type Poll } from "#lib/polls/polls.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import RetryRow from "#lib/views/account/RetryRow.svelte";
  import { focusIsFree } from "#lib/views/account/row-steps.svelte.js";
  import PollEditor from "./PollEditor.svelte";

  const text = useText();
  const t = (key: string): string => text().t(key);

  let polls = $state.raw<readonly Poll[] | null>(null);
  let failed = $state(false);
  /** The poll whose form is open, "" for a new one. */
  let editing = $state<string | null>(null);

  let asked = 0;
  const load = async (): Promise<void> => {
    const turn = ++asked;
    failed = false;
    try {
      const read = await adminApi.polls();
      if (turn !== asked) return;
      polls = read;
      // The poll being edited is gone, and its form with it.
      if (editing && !read.some((poll) => poll.id === editing)) await close();
    } catch {
      if (turn === asked) failed = true;
    }
  };
  onMount(() => void load());

  let list = $state<HTMLElement>();
  /** Closes the form, with the focus back on the button that opened it. */
  const close = async (): Promise<void> => {
    const opener = editing;
    const free = focusIsFree(list);
    editing = null;
    await tick();
    if (!free) return;
    const buttons = [...(list?.querySelectorAll<HTMLElement>("[data-edit]") ?? [])];
    (buttons.find((each) => each.dataset.edit === opener) ?? buttons[0])?.focus();
  };
  /** Shows the change at once and closes the form, then reads the list again. */
  const done = async (id: string, saved: Poll | null): Promise<void> => {
    const known = polls?.some((poll) => poll.id === id) ?? false;
    if (!saved) polls = polls?.filter((poll) => poll.id !== id) ?? null;
    else if (known) polls = polls?.map((poll) => (poll.id === id ? saved : poll)) ?? null;
    else polls = [saved, ...(polls ?? [])];
    await close();
    await load();
  };
  const time = (value: string): string =>
    formatDateTime(Date.parse(value), text().locale, displayTimeZone.current);
  const votesOf = (poll: Poll): number => poll.options.reduce((sum, each) => sum + each.votes, 0);
</script>

<div bind:this={list}>
  <RowList>
    <li class="flex flex-col gap-3 bg-surf p-3">
      {#if editing === ""}
        <PollEditor poll={null} ondone={done} oncancel={close} onfailed={load} />
      {:else}
        <Button size="lg" data-edit="" disabled={editing !== null} onclick={() => (editing = "")}
          >{t("admin.poll.new")}</Button
        >
      {/if}
    </li>
    {#if failed}
      <li><RetryRow onclick={load} /></li>
    {:else if polls === null}
      <li class="lanes h-14 bg-surf" aria-busy="true"></li>
    {/if}
    {#each polls ?? [] as poll (poll.id)}
      <li class="flex min-h-14 flex-col justify-center gap-3 bg-surf px-3 py-2">
        <div class="flex items-center gap-3">
          <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span id="poll-{poll.id}" class="text-sm font-bold wrap-break-word"
              >{pollText(poll.title, text().locale)}</span
            >
            <span class="font-mono text-xs text-muted"
              >{time(poll.opensAt)} – {time(poll.closesAt)} · {text().f("vote.count", {
                count: votesOf(poll),
                number: String(votesOf(poll))
              })}</span
            >
          </span>
          {#if editing !== poll.id}
            <Button
              size="lg"
              data-edit={poll.id}
              disabled={editing !== null}
              aria-describedby="poll-{poll.id}"
              onclick={() => (editing = poll.id)}>{t("admin.poll.edit")}</Button
            >
          {/if}
        </div>
        {#if editing === poll.id}
          <PollEditor {poll} ondone={done} oncancel={close} onfailed={load} />
        {/if}
      </li>
    {/each}
  </RowList>
</div>
