<script lang="ts">
  // The code field of My support (DESIGN.md › My support): redeems a ticket's code.
  import { supporter } from "#lib/account/supporter.svelte.js";
  import Button from "#lib/components/content/Button.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { RowSteps } from "./row-steps.svelte.js";

  let { onused }: { onused: (row?: HTMLElement) => void } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();

  let row = $state<HTMLElement>();
  let code = $state("");
  const steps = new RowSteps<"none">("none", () => row);
  const { busy, problem } = $derived(steps);

  const redeem = (event: SubmitEvent): void => {
    event.preventDefault();
    const done = (): void => {
      code = "";
      onused(row);
    };
    void steps.run(() => supporter.redeem(code.normalize("NFKC").trim()), done, {
      other: "support.ticket.problem.other"
    });
  };
</script>

<li bind:this={row} class="bg-surf p-3">
  <form class="flex flex-col gap-2" onsubmit={redeem} novalidate>
    <label for={`${id}-code`} class="text-xs font-bold">{t("support.ticket.field")}</label>
    <div class="flex gap-2">
      <input
        id={`${id}-code`}
        class="min-h-11 w-full min-w-0 border border-line2 bg-bg px-3 font-mono text-base uppercase outline-hi focus-visible:outline-2"
        type="text"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        maxlength="64"
        aria-invalid={problem !== null}
        aria-describedby={problem ? `${id}-problem` : undefined}
        bind:value={code}
      />
      <Button type="submit" size="lg" {busy} disabled={busy || code.trim() === ""}
        >{t("support.ticket.redeem")}</Button
      >
    </div>
    {#if problem}
      <p id={`${id}-problem`} class="text-xs font-bold text-now" role="alert">{t(problem)}</p>
    {/if}
  </form>
</li>
