import { expect, it, vi } from "vitest";
import { testAppEnvironment } from "../../../test/assert-app-environment.js";
import { variables } from "./env.js";

const appEnvironment = vi.hoisted(() => ({ building: false }));
vi.mock("$app/env", () => ({
  get building() {
    return appEnvironment.building;
  }
}));

testAppEnvironment(
  variables,
  {
    private: [
      "COMPOSED_IMAGE_ALLOWED_REFERERS",
      "COMPOSED_IMAGE_MAX_CONCURRENT_READS",
      "COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS",
      "PAGE_CACHE",
      "ROBOTS_NOINDEX",
      "SEKAI_API_BASE_URL",
      "SEKAI_MASTER_API_BASE_URL",
      "SEKAI_REMOTE_ASSET_BASE_URL"
    ],
    public: [
      "PUBLIC_CF_WEB_ANALYTICS_TOKEN",
      "PUBLIC_CLASSIC_SITE_BASE_URL",
      "PUBLIC_COMPOSED_CARD_THUMBNAILS",
      "PUBLIC_KOFI_URL",
      "PUBLIC_MEDIA_LAB_SITE_BASE_URL",
      "PUBLIC_PATREON_URL",
      "PUBLIC_REMOTE_ASSET_BASE_URL",
      "PUBLIC_SEKAI_I18N_BASE_URL",
      "PUBLIC_SHARED_COOKIE_DOMAIN",
      "PUBLIC_SUPPORT_PAGE_URL",
      "PUBLIC_TOOLS_SITE_BASE_URL"
    ],
    hostnames: ["COMPOSED_IMAGE_ALLOWED_REFERERS", "PUBLIC_SHARED_COOKIE_DOMAIN"],
    tokens: ["PUBLIC_CF_WEB_ANALYTICS_TOKEN"],
    flags: ["PAGE_CACHE", "PUBLIC_COMPOSED_CARD_THUMBNAILS", "ROBOTS_NOINDEX"],
    paths: ["PUBLIC_CLASSIC_SITE_BASE_URL", "PUBLIC_REMOTE_ASSET_BASE_URL"],
    unvalidated: [
      "COMPOSED_IMAGE_MAX_CONCURRENT_READS",
      "COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS",
      "PUBLIC_KOFI_URL",
      "PUBLIC_PATREON_URL"
    ],
    requiredAtRuntime: ["PUBLIC_REMOTE_ASSET_BASE_URL"]
  },
  (building) => {
    appEnvironment.building = building;
  }
);

it.each(["ROBOTS_NOINDEX", "PAGE_CACHE", "PUBLIC_COMPOSED_CARD_THUMBNAILS"] as const)(
  "accepts only true or false as the %s switch",
  (name) => {
    const validate = (input: string) => variables[name].schema["~standard"].validate(input);

    expect(validate("false")).toEqual({ value: "false" });
    expect(validate(" true ")).toEqual({ value: "true" });
    for (const input of ["TRUE", "1", "yes", "noindex"]) {
      expect(validate(input), input).toHaveProperty("issues");
    }
  }
);

it("rejects a classic skin base URL the switch cannot append a page path to", () => {
  const validate = (input: string) =>
    variables.PUBLIC_CLASSIC_SITE_BASE_URL.schema["~standard"].validate(input);

  expect(validate("/classic/")).toEqual({ value: "/classic/" });
  for (const input of ["/classic?preview=1", "https://classic.test/#top", "/", " / "]) {
    expect(validate(input), input).toHaveProperty("issues");
  }
});

it("reads the composed image Referer allow list as normalised host names", () => {
  const validate = (input: string) =>
    variables.COMPOSED_IMAGE_ALLOWED_REFERERS.schema["~standard"].validate(input);

  expect(validate(" example.org, .example.org ")).toEqual({ value: "example.org,.example.org" });
  for (const input of ["https://example.org", "example.org:443", "*.example.org"]) {
    expect(validate(input), input).toHaveProperty("issues");
  }
});
