// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({ go: vi.fn(), open: vi.fn() }));
vi.mock("#lib/navigate.js", () => ({ goToView: fake.go }));
vi.mock("#lib/layers/controller.js", () => ({ openLayer: fake.open }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ t: (key: string) => key, f: (key: string) => key })
}));

const { default: Page } = await import("./+page.svelte");

const arriveAt = (path: string): void => {
  fake.go.mockImplementation(async () => window.history.replaceState(null, "", path));
};

beforeEach(() => {
  fake.go.mockReset();
  fake.open.mockReset();
  window.history.replaceState(null, "", "/redeem");
});
afterEach(cleanup);

describe("/redeem", () => {
  it("opens My support over Me", async () => {
    arriveAt("/me?server=jp");
    render(Page);
    await vi.waitFor(() => expect(fake.open).toHaveBeenCalledWith("supporter"));
    expect(fake.go).toHaveBeenCalledWith("/me", { replace: true });
  });

  it("opens nothing over the page a visitor went to meanwhile", async () => {
    arriveAt("/library");
    render(Page);
    await vi.waitFor(() => expect(fake.go).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(fake.open).not.toHaveBeenCalled();
  });
});
