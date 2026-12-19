import assert from "node:assert/strict";
import { test } from "node:test";
import { compareRoutes, urlShapes } from "./check-route-parity.mjs";

test("an optional parameter answers with and without it", () => {
  assert.deepEqual(urlShapes("/mysekai/fixtures/[[region]]"), [
    "/mysekai/fixtures",
    "/mysekai/fixtures/[]"
  ]);
  assert.deepEqual(urlShapes("/"), ["/"]);
});

test("reports Reborn pages without a Neo route, apart from those not ported", () => {
  const { missing, notPorted } = compareRoutes(
    ["/cards/[region]", "/card/[region]/[id]", "/news/[region]", "/support"],
    ["/cards/[[region]]", "/card/[r]/[cardId]"],
    { "/support": "shell page" }
  );
  assert.deepEqual(missing, ["/news/[region]"]);
  assert.deepEqual(notPorted, ["/support"]);
});
