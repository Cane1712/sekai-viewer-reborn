import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import RouteErrorPanel from "./route-error-panel.svelte";
import { mapSearchOutlineIcon, refreshCircleIcon } from "./icons";

const baseProps = {
  kicker: "404",
  title: "We couldn't find that page.",
  description: "The link may be outdated.",
  home: { href: "/", label: "Back to home" },
  path: "/cards/jp"
};

const statusIconPath = (icon: { body: string }): string => /d="([^"]+)"/.exec(icon.body)?.[1] ?? "";

describe("RouteErrorPanel", () => {
  it("renders a labelled region with the title as the page heading", () => {
    render(RouteErrorPanel, { ...baseProps, notFound: true, titleId: "custom-title" });

    const heading = screen.getByRole("heading", { level: 1, name: baseProps.title });
    expect(heading.id).toBe("custom-title");
    expect(screen.getByRole("region", { name: baseProps.title })).toBeTruthy();
    expect(screen.getByText(baseProps.description)).toBeTruthy();
    expect(screen.getByText("404")).toBeTruthy();
  });

  it("uses the not-found icon for a 404 and the refresh icon otherwise", () => {
    const { container, unmount } = render(RouteErrorPanel, { ...baseProps, notFound: true });
    expect(container.querySelector("svg path")?.getAttribute("d")).toBe(
      statusIconPath(mapSearchOutlineIcon)
    );
    unmount();

    const other = render(RouteErrorPanel, { ...baseProps, notFound: false, kicker: "Error" });
    expect(other.container.querySelector("svg path")?.getAttribute("d")).toBe(
      statusIconPath(refreshCircleIcon)
    );
  });

  it("links home and hides the retry action and hint unless they are given", () => {
    render(RouteErrorPanel, { ...baseProps, notFound: true });

    expect(screen.getByRole("link", { name: "Back to home" }).getAttribute("href")).toBe("/");
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("offers a retry of the same URL, with a full reload only when asked", () => {
    const { unmount } = render(RouteErrorPanel, {
      ...baseProps,
      notFound: false,
      retry: { href: "/cards/jp?page=2", label: "Retry" }
    });
    const retry = screen.getByRole("link", { name: "Retry" });
    expect(retry.getAttribute("href")).toBe("/cards/jp?page=2");
    expect(retry.hasAttribute("data-sveltekit-reload")).toBe(false);
    unmount();

    render(RouteErrorPanel, {
      ...baseProps,
      notFound: false,
      retry: { href: "/cards/jp?page=2", label: "Retry", reload: true }
    });
    expect(screen.getByRole("link", { name: "Retry" }).hasAttribute("data-sveltekit-reload")).toBe(
      true
    );
  });

  it("shows the site label, next step, hint and support link", () => {
    render(RouteErrorPanel, {
      ...baseProps,
      notFound: false,
      kicker: "Page unavailable",
      siteLabel: "Sekai Tools",
      nextStep: "Try again later.",
      hint: "If this keeps happening, please try again later.",
      support: { href: "https://support.example.test/", label: "Support" }
    });

    expect(screen.getByText("Sekai Tools")).toBeTruthy();
    expect(screen.getByText("Page unavailable")).toBeTruthy();
    expect(screen.getByText("Try again later.")).toBeTruthy();
    expect(screen.getByText(/If this keeps happening/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Support" }).getAttribute("href")).toBe(
      "https://support.example.test/"
    );
  });

  it("shows the support link only together with the hint", () => {
    render(RouteErrorPanel, {
      ...baseProps,
      notFound: true,
      support: { href: "https://support.example.test/", label: "Support" }
    });

    expect(screen.queryByRole("link", { name: "Support" })).toBeNull();
  });

  it("applies the panel class to the card", () => {
    render(RouteErrorPanel, { ...baseProps, notFound: true, panelClass: "content-card-shell" });

    expect(screen.getByRole("region").classList.contains("content-card-shell")).toBe(true);
  });

  it("renders the requested path as plain text", () => {
    const path = "/<img src=x onerror=alert(1)>";
    const { container } = render(RouteErrorPanel, { ...baseProps, notFound: true, path });

    expect(screen.getByText(path).getAttribute("title")).toBe(path);
    expect(container.querySelector("img")).toBeNull();
  });
});
