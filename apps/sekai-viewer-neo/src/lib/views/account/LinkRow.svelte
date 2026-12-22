<script lang="ts">
  // One site in My support (DESIGN.md › My support): links or unlinks the visitor's account
  // there. Patreon asks on its own page; Ko-fi and 爱发电 send a code to the supporter that the
  // email or the order number names. Unlinking asks once in place.
  import { tick } from "svelte";
  import { problemKey, problemOf, supporter } from "#lib/account/supporter.svelte.js";
  import Icon from "#lib/components/Icon.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { pageUrl } from "#lib/layers/controller.js";
  import { siteOfProvider, type LinkProvider } from "#lib/support/entitlements.js";
  import { siteIcons } from "#lib/support/site-icons.js";

  let { provider, linked }: { provider: LinkProvider; linked: boolean } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();

  const site = $derived(siteOfProvider[provider]);
  const name = $derived(site === "afdian" ? t("support.afdian") : site);

  /** What the row shows under its name. */
  let step = $state<"none" | "account" | "code" | "unlink">("none");
  let input = $state("");
  let code = $state("");
  let busy = $state(false);
  let problem = $state<string | null>(null);
  let row = $state<HTMLElement>();

  /** Whether the focus is nowhere or in this row: never take it from another control. */
  const focusIsFree = (): boolean =>
    !document.activeElement ||
    document.activeElement === document.body ||
    row?.contains(document.activeElement) === true;

  /** Shows a step with the focus on its first control (the row's button when it closes). */
  const show = async (next: typeof step): Promise<void> => {
    const free = focusIsFree();
    step = next;
    problem = null;
    code = "";
    await tick();
    if (free) row?.querySelector<HTMLElement>("input, button")?.focus();
  };

  /** The code as digits, however it was pasted ("123 456", full-width). */
  const digits = $derived(code.normalize("NFKC").replace(/\D/g, ""));

  /** Runs one request at a time, then shows `next`; a failure is said under the row, with the
   *  focus back on the control that asked (it was disabled meanwhile). */
  const run = async (
    ask: () => Promise<void>,
    next: typeof step,
    failed?: string
  ): Promise<void> => {
    if (busy) return;
    const asked = document.activeElement;
    busy = true;
    problem = null;
    try {
      await ask();
    } catch (error) {
      problem = failed ?? problemKey(problemOf(error));
    }
    busy = false;
    if (problem === null) return show(next);
    await tick();
    if (focusIsFree() && asked instanceof HTMLElement && row?.contains(asked)) asked.focus();
  };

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
