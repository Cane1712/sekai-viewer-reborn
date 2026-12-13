import { describe, expect, it } from "vitest";
import packageJson from "../../package.json";
import { load } from "../routes/+layout.server";

describe("content-site layout server load", () => {
  it("takes nothing from the request, so every visitor gets the same data", async () => {
    // No event is passed: a load that read a cookie, a header or the URL would throw here.
    const loadWithoutRequest = load as unknown as () => unknown;

    expect(load).toHaveLength(0);
    expect(await loadWithoutRequest()).toEqual({ siteVersion: packageJson.version });
  });
});
