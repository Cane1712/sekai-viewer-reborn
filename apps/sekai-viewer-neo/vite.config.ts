import adapter from "@sveltejs/adapter-node";
import { defineConfig, loadEnv } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // In development the storage host can be proxied under a local path, as in content-site.
  const proxyPath = env.VITE_REMOTE_ASSET_PROXY_PATH;
  const proxyTarget = env.VITE_REMOTE_ASSET_PROXY_TARGET;
  const enableProxy = mode === "development" && env.VITE_REMOTE_ASSET_PROXY_ENABLED === "true";
  if (enableProxy && (!proxyPath || !proxyTarget)) {
    throw new Error(
      "VITE_REMOTE_ASSET_PROXY_PATH and VITE_REMOTE_ASSET_PROXY_TARGET are required when VITE_REMOTE_ASSET_PROXY_ENABLED=true."
    );
  }

  return {
    plugins: [
      sveltekit({
        adapter: adapter(),
        // A new deployment is noticed within ten minutes, as in the other apps.
        version: { pollInterval: 600_000 },
        // The reminder service worker is registered only once a visitor turns reminders on
        // (`src/lib/reminders/push.ts`), not on every visit.
        serviceWorker: { register: false }
      }),
      tailwindcss()
    ],
    // The composer's sources use extensionless relative imports, which Node cannot load as an
    // external package: Vite compiles it into the server code (sharp stays external). uqr (the
    // share sheet's QR code) is compiled in too: the image ships no node_modules but sharp's.
    ssr: { noExternal: ["@platform/image-composer", "uqr"] },
    server: {
      host: "localhost",
      strictPort: true,
      ...(enableProxy
        ? {
            proxy: {
              [proxyPath as string]: {
                target: proxyTarget,
                changeOrigin: true,
                secure: true,
                rewrite: (path: string) => path.slice((proxyPath as string).length),
                configure: (proxy) => {
                  proxy.on("proxyReq", (proxyReq) => {
                    proxyReq.removeHeader("origin");
                    proxyReq.removeHeader("referer");
                  });
                }
              }
            }
          }
        : {})
    }
  };
});
