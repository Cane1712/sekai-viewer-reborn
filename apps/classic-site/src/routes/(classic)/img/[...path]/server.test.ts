// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const publicEnv = vi.hoisted(() => ({ PUBLIC_COMPOSED_CARD_THUMBNAILS: "true" }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get PUBLIC_COMPOSED_CARD_THUMBNAILS() {
    return publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS;
  }
}));

import { GET } from "./+server";

const PICTURE = "/classic/img/card/thumbnail/en/res001_no001_normal.webp";

const get = async (pathAndQuery: string): Promise<Response> => {
  const url = new URL(`https://classic.example.test${pathAndQuery}`);
  return await GET({ request: new Request(url), url } as Parameters<typeof GET>[0]);
};

afterEach(() => {
  publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
});

// The rendered answers are Reborn's handler's, tested in content-site.
describe("GET /img/[...path]", () => {
  it("answers 404 while composed pictures are off", async () => {
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "false";
    const response = await get(`${PICTURE}?r=4&a=cool&v=3`);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("reads the picture URL below the base path", async () => {
    // Only a URL the handler recognised as a picture can be refused for its query.
    const response = await get(`${PICTURE}?a=cool&r=4&v=3`);
    expect(response.status).toBe(400);
  });
});
