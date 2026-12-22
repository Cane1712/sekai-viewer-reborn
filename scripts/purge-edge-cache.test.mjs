import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("../deploy/helm/sekai-viewer-reborn/files/purge-edge-cache.mjs", import.meta.url)
);
const TOKEN = "test-token-value";
const accepted = [200, { success: true, errors: [] }];

/** Runs the script against a stand-in API that gives `answers` in turn, the last one repeated. */
const run = async (answers, env = {}) => {
  const requests = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const [status, answer] = answers[Math.min(requests.length, answers.length - 1)];
    requests.push({ method: request.method, url: request.url, headers: request.headers, body });
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(answer));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const child = spawn(process.execPath, [script], {
    env: {
      CLOUDFLARE_API_BASE_URL: `http://127.0.0.1:${server.address().port}`,
      CLOUDFLARE_API_TOKEN: TOKEN,
      CLOUDFLARE_ZONE_ID: "zone",
      EDGE_PURGE_TAG: "neo-pages-neo.test",
      EDGE_PURGE_AGAIN_SECONDS: "0.01",
      EDGE_PURGE_RETRY_SECONDS: "0.01",
      ...env
    }
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  const code = await new Promise((resolve) => child.on("close", resolve));
  server.close();
  assert.ok(!output.includes(TOKEN), "the token is never printed");
  return { code, output, requests };
};

test("purges the tag twice", async () => {
  const { code, requests } = await run([accepted]);
  assert.equal(code, 0);
  assert.equal(requests.length, 2);
  for (const { method, url, headers, body } of requests) {
    assert.equal(method, "POST");
    assert.equal(url, "/zones/zone/purge_cache");
    assert.equal(headers.authorization, `Bearer ${TOKEN}`);
    assert.deepEqual(JSON.parse(body), { tags: ["neo-pages-neo.test"] });
  }
});

test("tries again after a rate limit or a server error", async () => {
  const { code, requests } = await run([[429, {}], [502, {}], accepted]);
  assert.equal(code, 0);
  assert.equal(requests.length, 4);
});

test("gives up after four attempts", async () => {
  const { code, requests } = await run([[500, {}]]);
  assert.equal(code, 1);
  assert.equal(requests.length, 4);
});

test("fails at once, naming the error, when the token is refused", async () => {
  const { code, output, requests } = await run([
    [403, { success: false, errors: [{ code: 10000, message: "Authentication error" }] }]
  ]);
  assert.equal(code, 1);
  assert.equal(requests.length, 1);
  assert.match(output, /HTTP 403, Cloudflare error 10000/);
});

test("fails without its settings", async () => {
  const { code, output, requests } = await run([accepted], { CLOUDFLARE_ZONE_ID: "" });
  assert.equal(code, 1);
  assert.match(output, /CLOUDFLARE_ZONE_ID is not set/);
  assert.equal(requests.length, 0);
});
