<script lang="ts">
  // Someone on the public supporters, taken off or put back at once. Who hid themselves stays so.
  import { problemOf } from "#lib/account/supporter.svelte.js";
  import { adminApi, type AdminSupporter } from "#lib/admin/admin-api.js";
  import Button from "#lib/components/content/Button.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  import { useText } from "#lib/i18n/context.js";
  import SupporterAvatar from "#lib/support/SupporterAvatar.svelte";
  import SupporterName from "#lib/support/SupporterName.svelte";
  import { tiers } from "#lib/support/tiers.js";
  import { RowSteps } from "#lib/views/account/row-steps.svelte.js";

  let {
    person,
    onchanged,
    onstale
  }: {
    person: AdminSupporter;
    onchanged: (hidden: boolean) => void;
    /** Changed elsewhere since: the list has to be read again. */
    onstale: () => Promise<void>;
  } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();

  let row = $state<HTMLElement>();
  const steps = new RowSteps<"none">("none", () => row);
  const labelKey = $derived(
    person.hidden === "self"
      ? "admin.supporters.hiddenSelf"
      : person.hidden === "owner"
        ? "admin.supporters.hidden"
        : person.level === 0
          ? "support.tips"
          : (tiers.find(({ level }) => level === person.level)?.labelKey ?? "support.tier.4")
  );

  const change = (): void => {
    const ask = async (): Promise<void> => {
      const hidden = person.hidden === null;
      try {
        await adminApi.hideSupporter(person.key, hidden);
      } catch (error) {
        if (problemOf(error) !== "NOTHING_TO_CHANGE") throw error;
        return onstale();
      }
      onchanged(hidden);
    };
    void steps.run(ask, () => steps.show("none"), { other: "support.ticket.problem.other" });
  };
</script>

<li bind:this={row} class="bg-surf">
  <div class={rowClass()}>
    {#if person.level !== 0}
      <SupporterAvatar avatar={person.avatar} level={person.level} class="size-8" />
    {/if}
    <span id={`${id}-person`} class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class={["text-sm font-bold", person.hidden && "text-muted"]}
        ><SupporterName {person} /></span
      >
      <span class="text-xs text-muted">{t(labelKey)}</span>
    </span>
    {#if person.hidden !== "self"}
      <Button
        size="lg"
        variant={person.hidden ? "primary" : "secondary"}
        class="min-w-16"
        aria-describedby={`${id}-person`}
        busy={steps.busy}
        disabled={steps.busy}
        onclick={change}
        >{t(person.hidden ? "admin.supporters.show" : "admin.supporters.hide")}</Button
      >
    {/if}
  </div>
  {#if steps.problem}
    <p class="px-3 pb-2 text-xs font-bold text-now" role="alert">{t(steps.problem)}</p>
  {/if}
</li>
