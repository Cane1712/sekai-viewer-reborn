import { describe, expect, it, vi } from "vitest";
import { getRemoteAssetOrigin } from "./index";

const env = vi.hoisted(() => ({ base: "" }));
vi.mock("$app/env/public", () => ({
  get PUBLIC_REMOTE_ASSET_BASE_URL() {
    return env.base;
  }
}));

describe("getRemoteAssetOrigin", () => {
  it.each([
    {
      base: "https://storage.sekai.best",
      page: "https://sekai.best",
      origin: "https://storage.sekai.best"
    },
    {
      base: "https://cdn.example.test:8443/assets/",
      page: undefined,
      origin: "https://cdn.example.test:8443"
    },
    { base: "https://sekai.best/storage", page: "https://sekai.best", origin: null },
    { base: "/storage", page: "https://sekai.best", origin: null },
    { base: "", page: "https://sekai.best", origin: null }
  ])("gives $origin for $base on $page", ({ base, page, origin }) => {
    env.base = base;
    expect(getRemoteAssetOrigin(page)).toBe(origin);
  });
});
