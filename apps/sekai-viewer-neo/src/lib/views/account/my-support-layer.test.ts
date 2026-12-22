// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({ profile: null as { sub: string } | null, signIn: vi.fn() }));
vi.mock("#lib/account/account.svelte.js", () => ({ account }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ locale: "en", t: (key: string) => key, f: (key: string) => key })
}));

window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() })) as never;
const { supporter } = await import("#lib/account/supporter.svelte.js");
const { default: MySupportLayer } = await import("./MySupportLayer.svelte");

const until = new Date(Date.now() + 86_400_000).toISOString();
const running = { level: 2, until, adFree: { until }, sources: ["ticket"] };
const none = { level: 0, until: null, adFree: { until: null }, sources: [] };
const tickets = [{ id: "t1", level: 2, days: 31, expiresAt: until, hasCode: false }];

let use: (body: unknown) => void;
beforeEach(() => {
  const used = new Promise<unknown>((resolve) => (use = resolve));
  const answers: Record<string, () => unknown> = {
    "/api/account/entitlements": () => none,
    "/api/account/links": () => ({ available: [], links: [] }),
    "/api/account/tickets": () => ({ tickets }),
    "/api/account/tickets/t1/use": () => used,
    "/api/account/tickets/redeem": () => running
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => new Response(JSON.stringify(await answers[url]?.())))
  );
  account.profile = { sub: "u1" };
  supporter.follow({ sub: "u1", token: async () => "t" });
});
afterEach(() => {
  cleanup();
  supporter.leave();
  vi.unstubAllGlobals();
});

const button = (name: string) => screen.findByRole("button", { name });
const level = () => screen.findByText("support.badge");
const field = () => screen.getByLabelText<HTMLInputElement>("support.ticket.field");
const confirmUse = async (): Promise<void> => {
  await fireEvent.click(await button("support.ticket.use"));
  const confirm = await button("support.ticket.use");
  confirm.focus();
  await fireEvent.click(confirm);
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("MySupportLayer", () => {
  it("comes back to the code field after signing in", async () => {
    account.profile = null;
    render(MySupportLayer);
    await fireEvent.click(await button("account.signIn"));
    expect(account.signIn).toHaveBeenCalledWith("/redeem");
  });

  it("puts the focus on the level once a ticket was used", async () => {
    render(MySupportLayer);
    await confirmUse();
    use(running);
    const row = (await level()).parentElement;
    await vi.waitFor(() => expect(document.activeElement).toBe(row));
    expect(screen.queryByText("support.ticket.days")).toBeNull();
  });

  it("also where a pressed button does not take the focus (Safari)", async () => {
    const sheet = document.createElement("div");
    sheet.tabIndex = -1;
    document.body.append(sheet);
    render(MySupportLayer, { target: sheet });
    sheet.focus();
    await fireEvent.click(await button("support.ticket.use"));
    await vi.waitFor(() => expect(document.activeElement).not.toBe(sheet));
    sheet.focus();
    await fireEvent.click(await button("support.ticket.use"));
    use(running);
    const row = (await level()).parentElement;
    await vi.waitFor(() => expect(document.activeElement).toBe(row));
    cleanup();
    sheet.remove();
  });

  it("leaves the focus with a visitor who went on typing", async () => {
    render(MySupportLayer);
    await confirmUse();
    field().focus();
    use(running);
    await level();
    await settle();
    expect(document.activeElement).toBe(field());
  });

  it("puts the focus on the level after a code was redeemed", async () => {
    render(MySupportLayer);
    await screen.findByText("support.ticket.days");
    await fireEvent.input(field(), { target: { value: "7K3M" } });
    field().focus();
    await fireEvent.submit(field());
    const row = (await level()).parentElement;
    await vi.waitFor(() => expect(document.activeElement).toBe(row));
  });

  it("offers to stay off the public list once an account is linked, and says a failure", async () => {
    const answer = vi.mocked(fetch).getMockImplementation();
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (url === "/api/account/links") {
        const links = [{ provider: "kofi" }];
        return new Response(JSON.stringify({ available: ["kofi"], links, hidden: false }));
      }
      if (url === "/api/account/supporter-list") return new Response("{}", { status: 502 });
      return (answer as typeof fetch)(url, init);
    });
    render(MySupportLayer);
    const toggle = await screen.findByRole("switch", { name: "support.hideMe" });
    await fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    await screen.findByText("support.ticket.problem.other");
    await vi.waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("false"));

    // Whether they are on it is not known when that cannot be read.
    vi.mocked(fetch).mockImplementation(async () => new Response("{}", { status: 502 }));
    await fireEvent.click(toggle);
    await button("support.link.retry");
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
