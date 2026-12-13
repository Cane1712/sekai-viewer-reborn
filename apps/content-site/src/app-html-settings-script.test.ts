import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE } from "@platform/ui-shell/sidebar-rail";
import { supportedRegions } from "#lib/domain/regions.js";
import {
  DEFAULT_REGION,
  LEGACY_PREFERRED_REGION_COOKIE_NAME,
  PREFERRED_REGION_STORAGE_KEY,
  resolvePreferredRegion,
  SIDEBAR_COLLAPSED_COOKIE_NAME
} from "#lib/i18n/region.js";
import { getRegionQueryTarget } from "#lib/region-query.js";
import { SHARED_PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";

// The server never reads the saved region or sidebar state, so an inline script in app.html
// applies them before first paint. These tests run that script and hold it to the modules.
const appHtml = readFileSync(resolve(process.cwd(), "src/app.html"), "utf8");

const settingsScript = (() => {
  const script = [
    ...new DOMParser().parseFromString(appHtml, "text/html").querySelectorAll("script:not([src])")
  ]
    .map((element) => element.textContent ?? "")
    .find((text) => text.includes(SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE));
  if (!script) throw new Error("No inline settings script in src/app.html");
  return script;
})();

const root = document.documentElement;

/** Runs the script for `href`, returning where it sent the page (null when it stayed). */
const runScript = (href = "http://localhost/"): string | null => {
  const url = new URL(href);
  const replace = vi.fn();
  const fakeLocation = { href: url.href, pathname: url.pathname, replace };
  (new Function("location", settingsScript) as (location: unknown) => void)(fakeLocation);
  return replace.mock.calls[0]?.[0] ?? null;
};

const setCookie = (name: string, value: string) => {
  document.cookie = `${name}=${value}; Path=/`;
};

afterEach(() => {
  for (const name of [
    SHARED_PREFERRED_REGION_COOKIE_NAME,
    LEGACY_PREFERRED_REGION_COOKIE_NAME,
    SIDEBAR_COLLAPSED_COOKIE_NAME
  ]) {
    document.cookie = `${name}=; Max-Age=0; Path=/`;
  }
  localStorage.clear();
  root.removeAttribute(SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE);
  root.style.visibility = "";
});

describe("the inline sidebar mark", () => {
  it("marks the root when the cookie saved a collapsed rail", () => {
    setCookie(SIDEBAR_COLLAPSED_COOKIE_NAME, "1");
    runScript("http://localhost/cards/jp");
    expect(root.hasAttribute(SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE)).toBe(true);
  });

  it.each(["0", "true", ""])("leaves the root alone for %j", (value) => {
    setCookie(SIDEBAR_COLLAPSED_COOKIE_NAME, value);
    runScript();
    expect(root.hasAttribute(SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE)).toBe(false);
  });

  it("removes the mark after 10 s when the layout never mounts", () => {
    vi.useFakeTimers();
    try {
      setCookie(SIDEBAR_COLLAPSED_COOKIE_NAME, "1");
      runScript("http://localhost/cards/jp");
      vi.advanceTimersByTime(9999);
      expect(root.hasAttribute(SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE)).toBe(true);
      vi.advanceTimersByTime(1);
      expect(root.hasAttribute(SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("is the mark the shared shell styles", () => {
    const shell = readFileSync(
      resolve(process.cwd(), "../../packages/ui-shell/src/viewer-shell.svelte"),
      "utf8"
    );
    expect(shell).toContain(`html[${SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE}]`);
  });
});

type SavedState = {
  shared?: string;
  legacy?: string;
  stored?: string;
  legacyHome?: string;
};

const saveState = ({ shared, legacy, stored, legacyHome }: SavedState) => {
  if (shared !== undefined) setCookie(SHARED_PREFERRED_REGION_COOKIE_NAME, shared);
  if (legacy !== undefined) setCookie(LEGACY_PREFERRED_REGION_COOKIE_NAME, legacy);
  if (stored !== undefined) localStorage.setItem(PREFERRED_REGION_STORAGE_KEY, stored);
  if (legacyHome !== undefined) localStorage.setItem("home-region", legacyHome);
};

const savedStates: [string, SavedState][] = [
  ["nothing", {}],
  ...supportedRegions.map((region): [string, SavedState] => [
    `shared ${region}`,
    { shared: region }
  ]),
  ["an invalid shared cookie and a legacy one", { shared: "xx", legacy: "tw" }],
  ["a legacy cookie", { legacy: "kr" }],
  ["a cookie over storage", { shared: "en", stored: "kr" }],
  ["storage", { stored: "cn" }],
  ["invalid storage", { stored: "xx", legacyHome: "kr" }],
  ["the legacy home key", { legacyHome: "tw" }],
  ["an invalid legacy home key", { legacyHome: "xx" }]
];

describe("the inline home region redirect", () => {
  it.each(savedStates)("sends a visitor with %s where the layout would", (_name, state) => {
    saveState(state);
    const sent = runScript();
    // The module migrates storage as it reads, so it runs after the script.
    const expected = getRegionQueryTarget(
      new URL("http://localhost/"),
      "/",
      resolvePreferredRegion()
    );

    expect(sent).toBe(expected?.href ?? null);
    expect(root.style.visibility).toBe(sent === null ? "" : "hidden");
  });

  it("keeps the region before the spoiler parameter, as `withRegionQuery` does", () => {
    saveState({ shared: "kr" });
    expect(runScript("http://localhost/?spoiler=true")).toBe(
      "http://localhost/?region=kr&spoiler=true"
    );
  });

  it.each(["?region=en", "?region=jp", "?region=jp&spoiler=true"])(
    "lets the URL's region %s win, so it never loops",
    (search) => {
      saveState({ shared: "kr" });
      expect(runScript(`http://localhost/${search}`)).toBeNull();
    }
  );

  it("replaces an invalid region parameter with the saved one", () => {
    saveState({ shared: "kr" });
    expect(runScript("http://localhost/?region=xx")).toBe("http://localhost/?region=kr");
  });

  it("never adds the default region", () => {
    saveState({ shared: DEFAULT_REGION });
    expect(runScript()).toBeNull();
  });

  it("only acts on the home page", () => {
    saveState({ shared: "kr" });
    expect(runScript("http://localhost/cards/jp")).toBeNull();
    expect(runScript("http://localhost/updates")).toBeNull();
  });

  it("shows the page again when it cannot navigate", () => {
    saveState({ shared: "kr" });
    const replace = vi.fn(() => {
      throw new Error("sandboxed");
    });
    (new Function("location", settingsScript) as (location: unknown) => void)({
      href: "http://localhost/",
      pathname: "/",
      replace
    });
    expect(replace).toHaveBeenCalled();
    expect(root.style.visibility).toBe("");
  });

  it("shows the page again after 5 s when the navigation does not happen", () => {
    vi.useFakeTimers();
    try {
      saveState({ shared: "kr" });
      expect(runScript()).not.toBeNull();
      vi.advanceTimersByTime(4999);
      expect(root.style.visibility).toBe("hidden");
      vi.advanceTimersByTime(1);
      expect(root.style.visibility).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the page again when the back/forward cache restores it", () => {
    saveState({ shared: "kr" });
    runScript();
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }));
    expect(root.style.visibility).toBe("hidden");
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    expect(root.style.visibility).toBe("");
  });

  it("lists the same regions as the module", () => {
    expect(settingsScript).toContain(JSON.stringify(supportedRegions).replaceAll(",", ", "));
    expect(settingsScript).toContain(`const defaultRegion = "${DEFAULT_REGION}"`);
  });
});
