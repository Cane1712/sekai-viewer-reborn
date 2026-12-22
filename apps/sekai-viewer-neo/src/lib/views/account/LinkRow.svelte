<script lang="ts">
  // One site in My support (DESIGN.md › My support): links or unlinks the visitor's account
  // there. Patreon asks on its own page; Ko-fi and 爱发电 send a code to the supporter that the
  // email or the order number names. Unlinking asks once in place.
  import { supporter } from "#lib/account/supporter.svelte.js";
  import Icon from "#lib/components/Icon.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { pageUrl } from "#lib/layers/controller.js";
  import { siteOfProvider, type LinkProvider } from "#lib/support/entitlements.js";
  import { siteIcons } from "#lib/support/site-icons.js";
  import { siteName } from "#lib/support/site-name.js";
  import { RowSteps } from "./row-steps.svelte.js";

  let { provider, linked }: { provider: LinkProvider; linked: boolean } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();

  const site = $derived(siteOfProvider[provider]);
  const name = $derived(siteName(site, text()));

  let input = $state("");
  let code = $state("");
  let row = $state<HTMLElement>();
  const steps = new RowSteps<"none" | "account" | "code" | "unlink">("none", () => row);
  const { step, busy, problem } = $derived(steps);

  /** The code as digits, however it was pasted ("123 456", full-width). */
  const digits = $derived(code.normalize("NFKC").replace(/\D/g, ""));

  const show = (next: typeof steps.step): Promise<void> => {
    code = "";
    return steps.show(next);
  };
  const run = (ask: () => Promise<void>, next: typeof steps.step, failed?: string) =>
    steps.run(ask, () => show(next), { failed });

  const start = (): void => {
    if (provider !== "patreon") void show("account");
    else {
      const from = pageUrl();
      void run(() => supporter.startPatreon(from.pathname + from.search), "none");
    }
  };

  const send = (event: SubmitEvent): void => {
    event.preventDefault();
    if (provider === "patreon") return;
    const site = provider;
    void run(() => supporter.sendCode(site, input.trim()), "code");
  };

  const finish = (event: SubmitEvent): void => {
    event.preventDefault();
    if (provider === "patreon") return;
    const site = provider;
    void run(() => supporter.finishCode(site, digits), "none");
  };

  const unlink = (): void => {
    void run(() => supporter.unlink(provider), "none", "support.link.problem.unlink");
  };

  const field =
    "min-h-11 w-full min-w-0 border border-line2 bg-bg px-3 text-base outline-hi focus-visible:outline-2";
  const plain = "press min-h-11 px-4 text-sm font-bold hover:text-hi";
</script>

<li bind:this={row} class="flex min-h-14 flex-col justify-center gap-3 bg-surf px-3 py-2">
  <div class="flex items-center gap-3">
    <Icon icon={siteIcons[site]} class="shrink-0 text-hi" />
    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="text-sm font-bold">{name}</span>
      {#if linked}<span class="text-xs text-muted">{t("support.link.linked")}</span>{/if}
    </span>
    {#if step === "none"}
      <Button
        size="lg"
        {busy}
        disabled={busy}
        aria-label={`${t(linked ? "support.link.unlink" : "support.link")} ${name}`}
        onclick={() => (linked ? void show("unlink") : start())}
        >{t(linked ? "support.link.unlink" : "support.link")}</Button
      >
    {/if}
  </div>
  {#if step === "account"}
    <form class="flex flex-col gap-2" onsubmit={send} novalidate>
      <label for={`${id}-account`} class="text-xs font-bold"
        >{t(provider === "kofi" ? "support.link.email" : "support.link.order")}</label
      >
      <input
        id={`${id}-account`}
        class={field}
        type={provider === "kofi" ? "email" : "text"}
        inputmode={provider === "kofi" ? "email" : "numeric"}
        autocomplete={provider === "kofi" ? "email" : "off"}
        maxlength={provider === "kofi" ? 254 : 64}
        aria-invalid={problem !== null}
        aria-describedby={problem ? `${id}-problem` : undefined}
        bind:value={input}
      />
      <div class="flex gap-2">
        <button type="button" class={plain} disabled={busy} onclick={() => show("none")}
          >{t("settings.data.cancel")}</button
        >
        <Button
          type="submit"
          variant="primary"
          size="lg"
          {busy}
          disabled={busy || input.trim() === ""}>{t("support.link.send")}</Button
        >
      </div>
    </form>
  {:else if step === "code"}
    <form class="flex flex-col gap-2" onsubmit={finish} novalidate>
      <p id={`${id}-sent`} class="text-sm">{t(`support.link.sent.${provider}`)}</p>
      <label for={`${id}-code`} class="text-xs font-bold">{t("support.link.code")}</label>
      <input
        id={`${id}-code`}
        class={[field, "font-mono"]}
        inputmode="numeric"
        autocomplete="one-time-code"
        aria-invalid={problem !== null}
        aria-describedby={problem ? `${id}-problem` : `${id}-sent`}
        bind:value={code}
      />
      <div class="flex gap-2">
        <button type="button" class={plain} disabled={busy} onclick={() => show("account")}
          >{t("support.link.again")}</button
        >
        <Button
          type="submit"
          variant="primary"
          size="lg"
          {busy}
          disabled={busy || digits.length !== 6}>{t("support.link")}</Button
        >
      </div>
    </form>
  {:else if step === "unlink"}
    <p class="text-sm font-bold">{text().f("support.link.unlinkAsk", { site: name })}</p>
    <div class="flex gap-2">
      <button type="button" class={plain} disabled={busy} onclick={() => show("none")}
        >{t("settings.data.cancel")}</button
      >
      <Button variant="primary" size="lg" {busy} disabled={busy} onclick={unlink}
        >{t("support.link.unlink")}</Button
      >
    </div>
  {/if}
  {#if problem}
    <p id={`${id}-problem`} class="text-xs font-bold text-now" role="alert">{t(problem)}</p>
  {/if}
</li>
