// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supporter = vi.hoisted(() => ({
  startPatreon: vi.fn(),
  sendCode: vi.fn(),
  finishCode: vi.fn(),
  unlink: vi.fn()
}));
vi.mock("#lib/account/supporter.svelte.js", () => ({
  supporter,
  problemOf: (error: Error) => error.message,
  problemKey: (code: string) => `problem ${code}`
}));
vi.mock("#lib/layers/controller.js", () => ({
  pageUrl: () => new URL("https://neo.test/library?cat=cards#x")
}));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ t: (key: string) => key, f: (key: string) => key })
}));

const { default: LinkRow } = await import("./LinkRow.svelte");

beforeEach(() => {
  for (const each of Object.values(supporter)) each.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("LinkRow", () => {
  it("sends a code, then links with it", async () => {
    render(LinkRow, { provider: "kofi", linked: false });
    await press("support.link Ko-fi");
    const email = screen.getByLabelText("support.link.email");
    await waitFor(() => expect(document.activeElement).toBe(email));
    await fireEvent.input(email, { target: { value: " a@b.test " } });
    await press("support.link.send");
    expect(supporter.sendCode).toHaveBeenCalledWith("kofi", "a@b.test");
    const code = await screen.findByLabelText("support.link.code");
    expect(screen.getByText("support.link.sent.kofi")).toBeTruthy();
    supporter.finishCode.mockRejectedValueOnce(new Error("INVALID_LINK_CODE"));
    const link6 = screen.getByRole<HTMLButtonElement>("button", { name: "support.link" });
    await fireEvent.input(code, { target: { value: "12345" } });
    expect(link6.disabled).toBe(true);
    await fireEvent.input(code, { target: { value: " 123 ４５6" } });
    link6.focus();
    await press("support.link");
    expect((await screen.findByRole("alert")).textContent).toBe("problem INVALID_LINK_CODE");
    await waitFor(() => expect(document.activeElement).toBe(link6));
    expect(code.getAttribute("aria-invalid")).toBe("true");
    await press("support.link");
    const link = await screen.findByRole("button", { name: "support.link Ko-fi" });
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(supporter.finishCode).toHaveBeenLastCalledWith("kofi", "123456");
  });

  it("asks for a new code from an empty field, one request at a time", async () => {
    render(LinkRow, { provider: "afdian", linked: false });
    await press("support.link support.afdian");
    const order = screen.getByLabelText("support.link.order");
    await fireEvent.input(order, { target: { value: "2026" } });
    let sent: () => void = () => {};
    supporter.sendCode.mockReturnValueOnce(new Promise<void>((resolve) => (sent = resolve)));
    const form = order.closest("form") as HTMLFormElement;
    await fireEvent.submit(form);
    await fireEvent.submit(form);
    expect(supporter.sendCode).toHaveBeenCalledTimes(1);
    sent();
    await fireEvent.input(await screen.findByLabelText("support.link.code"), {
      target: { value: "123456" }
    });
    await press("support.link.again");
    await press("support.link.send");
    const code = await screen.findByLabelText<HTMLInputElement>("support.link.code");
    expect(code.value).toBe("");
  });

  it("goes to Patreon from the page in view", async () => {
    render(LinkRow, { provider: "patreon", linked: false });
    await press("support.link Patreon");
    expect(supporter.startPatreon).toHaveBeenCalledWith("/library?cat=cards");
  });

  it("leaves the focus where the visitor moved it meanwhile", async () => {
    const other = document.body.appendChild(document.createElement("input"));
    for (const fail of [true, false]) {
      let settle: () => void = () => {};
      supporter.unlink.mockReturnValueOnce(
        new Promise<void>((resolve, reject) => {
          settle = () => (fail ? reject(new Error("x")) : resolve());
        })
      );
      render(LinkRow, { provider: "afdian", linked: true });
      await press("support.link.unlink support.afdian");
      await press("support.link.unlink");
      other.focus();
      settle();
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(document.activeElement).toBe(other);
      cleanup();
    }
    other.remove();
  });

  it("asks before it unlinks", async () => {
    render(LinkRow, { provider: "afdian", linked: true });
    await press("support.link.unlink support.afdian");
    expect(supporter.unlink).not.toHaveBeenCalled();
    supporter.unlink.mockRejectedValueOnce(new Error("x"));
    await press("support.link.unlink");
    expect((await screen.findByRole("alert")).textContent).toBe("support.link.problem.unlink");
    await press("support.link.unlink");
    expect(supporter.unlink).toHaveBeenLastCalledWith("afdian");
  });
});
