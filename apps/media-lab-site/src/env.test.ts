import { expect, it } from "vitest";
import { testAppEnvironment } from "../../../test/assert-app-environment.js";
import { variables } from "./env.js";

testAppEnvironment(variables, {
  private: ["SEKAI_API_BASE_URL", "SEKAI_MASTER_API_BASE_URL", "SEKAI_REMOTE_ASSET_BASE_URL"],
  public: [
    "PUBLIC_CF_WEB_ANALYTICS_TOKEN",
    "PUBLIC_CLASSIC_SITE_BASE_URL",
    "PUBLIC_CONTENT_SITE_BASE_URL",
    "PUBLIC_REMOTE_ASSET_BASE_URL",
    "PUBLIC_SEKAI_I18N_BASE_URL",
    "PUBLIC_SHARED_COOKIE_DOMAIN",
    "PUBLIC_SUPPORT_PAGE_URL"
  ],
  hostnames: ["PUBLIC_SHARED_COOKIE_DOMAIN"],
  tokens: ["PUBLIC_CF_WEB_ANALYTICS_TOKEN"],
  paths: ["PUBLIC_CLASSIC_SITE_BASE_URL", "PUBLIC_REMOTE_ASSET_BASE_URL"]
});

it("rejects a classic skin base URL the switch cannot append a page path to", () => {
  const validate = (input: string) =>
    variables.PUBLIC_CLASSIC_SITE_BASE_URL.schema["~standard"].validate(input);

  expect(validate("/classic/")).toEqual({ value: "/classic/" });
  for (const input of ["/classic?preview=1", "https://classic.test/#top", "/", " / "]) {
    expect(validate(input), input).toHaveProperty("issues");
  }
});
