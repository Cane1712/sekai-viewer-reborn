import { afterEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ ROBOTS_NOINDEX: "", PAGE_CACHE: "" }));
vi.mock("$app/env/private", () => ({
  get ROBOTS_NOINDEX() {
    return env.ROBOTS_NOINDEX;
  },
  get PAGE_CACHE() {
    return env.PAGE_CACHE;
  }
}));

import { applyRobotsNoindex, ROBOTS_NOINDEX_HEADER } from "./robots.js";

afterEach(() => {
  env.ROBOTS_NOINDEX = "";
});

describe("ROBOTS_NOINDEX", () => {
  it("adds nothing when unset or false", () => {
    for (const value of ["", "false"]) {
      env.ROBOTS_NOINDEX = value;
      expect(applyRobotsNoindex(new Response("ok")).headers.get("x-robots-tag")).toBeNull();
    }
  });

  it("marks every response noindex when true, redirects included", () => {
    env.ROBOTS_NOINDEX = "true";
    expect(applyRobotsNoindex(new Response("ok")).headers.get("x-robots-tag")).toBe(
      ROBOTS_NOINDEX_HEADER
    );
    const redirect = applyRobotsNoindex(Response.redirect("https://example.test/", 302));
    expect(redirect.headers.get("x-robots-tag")).toBe(ROBOTS_NOINDEX_HEADER);
    expect(redirect.status).toBe(302);
  });
});
