import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import errorMessages from "@platform/i18n-source/content-site/error.json";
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

describe("content-site route error page", () => {
  it("explains a 404 with the status kicker, a way home, a retry, and the path", () => {
    showError(404, "/event/jp/99999", "Not Found");

    expect(
      screen.getByRole("heading", { level: 1, name: errorMessages["errorPage.notFoundTitle"] })
    ).toBeTruthy();
    expect(
      screen.getByRole("region", { name: errorMessages["errorPage.notFoundTitle"] })
    ).toBeTruthy();
    expect(screen.getByText(errorMessages["errorPage.notFoundDescription"])).toBeTruthy();
    expect(screen.getByText("404")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: sharedMessages["shared.action.backToHome"] })
        .getAttribute("href")
    ).toBe("/");
    expect(
      screen.getByRole("link", { name: sharedMessages["shared.action.retry"] }).getAttribute("href")
    ).toBe("/event/jp/99999");
    expect(screen.getByText("/event/jp/99999")).toBeTruthy();
    expect(screen.queryByText(errorMessages["errorPage.tryLater"])).toBeNull();
    expect(screen.queryByRole("link", { name: sharedMessages["shared.shell.support"] })).toBeNull();
    expect(screen.getByRole("region").classList.contains("content-card-shell")).toBe(true);
    expect(document.title).toBe("404 | Sekai Viewer");
  });

  it("explains an unexpected error with the try-later hint and a support link", () => {
    showError(500, "/cards/jp?page=2", "Error: upstream exploded");

    expect(
      screen.getByRole("heading", { level: 1, name: errorMessages["errorPage.title"] })
    ).toBeTruthy();
    expect(screen.getByText(errorMessages["errorPage.kicker"])).toBeTruthy();
    expect(screen.getByText(errorMessages["errorPage.tryLater"])).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: sharedMessages["shared.shell.support"] })
        .getAttribute("href")
    ).toBe("/support");
    expect(
      screen.getByRole("link", { name: sharedMessages["shared.action.retry"] }).getAttribute("href")
    ).toBe("/cards/jp?page=2");
    // The pill shows only the path; the query stays in the retry link.
    expect(screen.getByText("/cards/jp")).toBeTruthy();
    expect(document.body.textContent).not.toContain("page=2");
    expect(document.body.textContent).not.toContain("upstream exploded");
    expect(document.title).toBe("500 | Sekai Viewer");
  });
});
