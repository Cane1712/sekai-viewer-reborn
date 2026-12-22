// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const steps: string[] = [];
  const step = (name: string) => async (): Promise<void> => void steps.push(name);
  return { steps, step, start: vi.fn(), finish: vi.fn(), go: vi.fn(), open: vi.fn() };
});
vi.mock("#lib/account/account.svelte.js", () => ({ account: { start: fake.start } }));
vi.mock("#lib/account/supporter.svelte.js", () => ({ supporter: { finishPatreon: fake.finish } }));
vi.mock("#lib/navigate.js", () => ({ goToView: fake.go }));
vi.mock("#lib/layers/controller.js", () => ({ openLayer: fake.open }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ t: (key: string) => key, f: (key: string) => key })
}));

const { default: Page } = await import("./+page.svelte");

beforeEach(() => {
  fake.steps.length = 0;
  fake.start.mockReset().mockImplementation(fake.step("start"));
  fake.finish.mockReset().mockImplementation(async (query: URLSearchParams) => {
    fake.steps.push(`finish ${query}`);
    return "/library";
  });
  fake.go.mockReset().mockImplementation(fake.step("go"));
  fake.open.mockReset().mockImplementation(() => fake.steps.push("open"));
  window.history.replaceState(null, "", "/link/patreon?code=c&state=s");
});
afterEach(cleanup);

describe("/link/patreon", () => {
  it("finishes the link once the account is there, then goes back with My support open", async () => {
    render(Page);
    await vi.waitFor(() =>
      expect(fake.steps).toEqual(["start", "finish code=c&state=s", "go", "open"])
    );
    expect(fake.go).toHaveBeenCalledWith("/library", { replace: true });
    expect(fake.open).toHaveBeenCalledWith("supporter");
  });

  it("does not get stuck when the account cannot start", async () => {
    fake.start.mockRejectedValue(new Error("x"));
    render(Page);
    await vi.waitFor(() => expect(fake.open).toHaveBeenCalled());
  });

  it("leaves a visitor who went elsewhere where they are", async () => {
    let finish: (from: string) => void = () => {};
    fake.finish.mockReturnValue(new Promise<string>((resolve) => (finish = resolve)));
    const { unmount } = render(Page);
    await vi.waitFor(() => expect(fake.finish).toHaveBeenCalled());
    unmount();
    finish("/library");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(fake.go).not.toHaveBeenCalled();
    expect(fake.open).not.toHaveBeenCalled();
  });
});
