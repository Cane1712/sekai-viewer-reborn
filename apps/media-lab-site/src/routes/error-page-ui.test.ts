// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import commonMessages from "@platform/i18n-source/media-lab-site/common.json";
import sharedMessages from "@platform/i18n-source/shared/shared.json";

const page = vi.hoisted(() => ({
  status: 500,
  url: new URL("http://localhost/"),
  error: null as App.Error | null,
  data: {} as Record<string, unknown>
}));

vi.mock("$app/state", () => ({ page }));

import ErrorPage from "./+error.svelte";

const showError = (status: number, path: string, message: string): void => {
  page.status = status;
  page.url = new URL(path, "http://localhost");
  page.error = { status, message } as App.Error;
  render(ErrorPage);
};

afterEach(() => {
  cleanup();
});

describe("media-lab-site route error page", () => {
  it("explains a 404 with the site and status kicker, a way home, and a retry", () => {
    showError(404, "/story-reader/missing", "Not Found");

    expect(
      screen.getByRole("heading", { level: 1, name: commonMessages["errorPage.notFoundTitle"] })
    ).toBeTruthy();
    expect(screen.getByText(commonMessages["errorPage.kicker"])).toBeTruthy();
    expect(screen.getByText("404")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: sharedMessages["shared.action.backToHome"] })
        .getAttribute("href")
    ).toBe("/");
    expect(
      screen.getByRole("link", { name: sharedMessages["shared.action.retry"] }).getAttribute("href")
    ).toBe("/story-reader/missing");
    expect(screen.getByText("/story-reader/missing")).toBeTruthy();
    expect(screen.queryByText(commonMessages["errorPage.tryLater"])).toBeNull();
    expect(document.title).toBe(`404 | ${commonMessages["shell.title"]}`);
  });

  it("explains an unexpected error with the generic kicker and the try-later hint", () => {
    showError(500, "/live2d?model=1", "Error: upstream exploded");

    expect(
      screen.getByRole("heading", { level: 1, name: commonMessages["errorPage.title"] })
    ).toBeTruthy();
    expect(screen.getByText(commonMessages["errorPage.errorKicker"])).toBeTruthy();
    expect(screen.getByText(commonMessages["errorPage.tryLater"])).toBeTruthy();
    expect(
      screen.getByRole("link", { name: sharedMessages["shared.action.retry"] }).getAttribute("href")
    ).toBe("/live2d?model=1");
    expect(screen.getByText("/live2d")).toBeTruthy();
    expect(document.body.textContent).not.toContain("model=1");
    expect(document.body.textContent).not.toContain("upstream exploded");
  });
});
