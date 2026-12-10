import { testAppEnvironment } from "../../../test/assert-app-environment.js";
import { variables } from "./env.js";

testAppEnvironment(variables, {
  private: ["SEKAI_API_BASE_URL", "SEKAI_MASTER_API_BASE_URL", "SEKAI_REMOTE_ASSET_BASE_URL"],
  public: [
    "PUBLIC_CF_WEB_ANALYTICS_TOKEN",
    "PUBLIC_CONTENT_SITE_BASE_URL",
    "PUBLIC_REMOTE_ASSET_BASE_URL",
    "PUBLIC_SEKAI_I18N_BASE_URL",
    "PUBLIC_SHARED_COOKIE_DOMAIN",
    "PUBLIC_SUPPORT_PAGE_URL"
  ],
  hostnames: ["PUBLIC_SHARED_COOKIE_DOMAIN"],
  tokens: ["PUBLIC_CF_WEB_ANALYTICS_TOKEN"],
  paths: ["PUBLIC_REMOTE_ASSET_BASE_URL"]
});
