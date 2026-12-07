// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import StoryEpisodeNav from "./StoryEpisodeNav.svelte";
import StoryReaderHeader from "./StoryReaderHeader.svelte";

afterEach(() => cleanup());

const headerProps = {
  identity: { region: "jp", storyType: "event", storyId: "event-1-1" },
  titleId: "reader-title",
  breadcrumb: {
    label: "Breadcrumb",
    rootLabel: "Story Reader",
    href: "/story-reader/event",
    storyTypeLabel: "Event story"
  },
  eyebrow: "Spark the Pulse",
  title: "Episode 1",
  metaLabels: { region: "Region", storyType: "Story type", storyId: "Story ID" },
  regionLabel: "Japan",
  storyTypeLabel: "Event story",
  modeSwitch: {
    label: "Reading mode",
    text: { href: "/story-reader/jp/event/event-1-1", label: "Text-Only", hint: "Text hint" },
    player: {
      href: "/live2d/story-reader/jp/event/event-1-1",
      label: "Live2D Player",
      hint: "Player hint"
    }
  },
  sourceHref: "https://example.test/event/jp/1",
  sourceLabel: "View event",
  externalLinkLabel: "Opens in a new window"
} as const;

describe("StoryReaderHeader", () => {
  it("links the breadcrumb back to the picker and names the heading", () => {
    render(StoryReaderHeader, { ...headerProps, mode: "text" });

    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(screen.getByRole("link", { name: "Story Reader" }).getAttribute("href")).toBe(
      "/story-reader"
    );
    expect(crumbs.querySelector("[aria-current]")).toBeNull();
    expect(screen.getByRole("link", { name: "Event story" }).getAttribute("href")).toBe(
      "/story-reader/event"
    );
    const heading = screen.getByRole("heading", { level: 1, name: "Episode 1" });
    expect(heading.id).toBe("reader-title");
    expect(screen.getByText("Spark the Pulse")).toBeTruthy();
  });

  it("marks the current mode and links the other one with its hint", () => {
    render(StoryReaderHeader, { ...headerProps, mode: "text" });

    const group = screen.getByRole("group", { name: "Reading mode" });
    expect(group.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe("Text-Only");
    const other = screen.getByRole("link", { name: "Live2D Player" });
    expect(other.getAttribute("href")).toBe("/live2d/story-reader/jp/event/event-1-1");
    expect(other.getAttribute("title")).toBe("Player hint");
    expect(screen.queryByRole("link", { name: "Text-Only" })).toBeNull();
  });

  it("opens the source in a new window and says so", () => {
    render(StoryReaderHeader, { ...headerProps, mode: "player" });

    const source = screen.getByRole("link", { name: "View event (Opens in a new window)" });
    expect(source.getAttribute("target")).toBe("_blank");
    expect(screen.getByRole("link", { name: "Text-Only" }).getAttribute("title")).toBe("Text hint");
  });
});

describe("StoryEpisodeNav", () => {
  const labels = { nav: "Episode navigation", previous: "Previous episode", next: "Next episode" };

  it("links both neighbours through the given address builder", () => {
    render(StoryEpisodeNav, {
      neighbors: {
        previous: { storyId: "a-1-1", title: "First" },
        next: { storyId: "a-1-3", title: "Third" }
      },
      hrefFor: (storyId: string) => `/story-reader/jp/unit/${storyId}`,
      labels,
      variant: "panel"
    });

    const nav = screen.getByRole("navigation", { name: "Episode navigation" });
    const links = nav.querySelectorAll("a");
    expect(links[0].getAttribute("href")).toBe("/story-reader/jp/unit/a-1-1");
    expect(links[0].getAttribute("rel")).toBe("prev");
    expect(links[1].getAttribute("href")).toBe("/story-reader/jp/unit/a-1-3");
    expect(links[1].getAttribute("rel")).toBe("next");
  });

  it("renders only the neighbour that exists", () => {
    render(StoryEpisodeNav, {
      neighbors: { previous: null, next: { storyId: "a-1-2", title: "Second" } },
      hrefFor: (storyId: string) => `/live2d/story-reader/jp/unit/${storyId}`,
      labels,
      variant: "cards"
    });

    expect(screen.queryByText("Previous episode")).toBeNull();
    expect(screen.getByRole("link", { name: /Next episode/ }).getAttribute("href")).toBe(
      "/live2d/story-reader/jp/unit/a-1-2"
    );
  });
});
