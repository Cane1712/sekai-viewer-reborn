// Drops a site's pages from Cloudflare's cache after a deploy: cached HTML names the previous
// build's files, which are gone. Run by templates/edge-purge-job.yaml in the site's own image,
// so it uses nothing but Node. Never print the token.
import { setTimeout as sleep } from "node:timers/promises";

const need = (name) => {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`${name} is not set`);
    process.exit(1);
  }
  return value;
};

const token = need("CLOUDFLARE_API_TOKEN");
const zone = need("CLOUDFLARE_ZONE_ID");
const tag = need("EDGE_PURGE_TAG");
const api = process.env.CLOUDFLARE_API_BASE_URL || "https://api.cloudflare.com/client/v4";
// A pod of the previous build may still answer while it shuts down, and the edge would keep that
// answer: purge once now and once after it is gone.
const again = Number(process.env.EDGE_PURGE_AGAIN_SECONDS || 35) * 1000;
const retry = Number(process.env.EDGE_PURGE_RETRY_SECONDS || 15) * 1000;
const ATTEMPTS = 4;

/** One request: null when Cloudflare accepted it, else what went wrong and whether to retry. */
const request = async () => {
  try {
    const response = await fetch(`${api}/zones/${encodeURIComponent(zone)}/purge_cache`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ tags: [tag] }),
      signal: AbortSignal.timeout(15_000)
    });
    const body = await response.json().catch(() => null);
    if (response.ok && body?.success === true) return null;
    const codes = Array.isArray(body?.errors) ? body.errors.map(({ code }) => code).join(", ") : "";
    return {
      problem: `HTTP ${response.status}${codes && `, Cloudflare error ${codes}`}`,
      final: response.status >= 400 && response.status < 500 && response.status !== 429
    };
  } catch (error) {
    return { problem: error instanceof Error ? error.name : "request failed", final: false };
  }
};

const purge = async () => {
  for (let attempt = 1; ; attempt += 1) {
    const failure = await request();
    if (failure === null) {
      console.log(`purged ${tag}`);
      return;
    }
    console.error(`purge of ${tag} failed (attempt ${attempt}): ${failure.problem}`);
    if (failure.final || attempt === ATTEMPTS) process.exit(1);
    await sleep(retry);
  }
};

await purge();
await sleep(again);
await purge();
