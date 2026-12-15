// A second SvelteKit project whose root is this folder. It reads the app's env files and shares
// the app's package.json, so run it from the app folder (`pnpm dev:classic`).
import adapter from "@sveltejs/adapter-node";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import {
  ignoreClassicBuildOutput,
  readClassicAppDir,
  readClassicBasePath,
  rebornStaticPlugin,
  routeKeyPlugin
} from "../../../packages/ui-classic/src/vite/classic-build.ts";
import { rebornRootPathPlugin } from "./src/lib/vite/reborn-root-paths.ts";

const classicRoot = fileURLToPath(new URL(".", import.meta.url));
const appRoot = fileURLToPath(new URL("..", import.meta.url));
const packagesRoot = fileURLToPath(new URL("../../../packages", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, appRoot, "");
  const proxyPath = env.VITE_REMOTE_ASSET_PROXY_PATH;
  const proxyTarget = env.VITE_REMOTE_ASSET_PROXY_TARGET;
  const enableProxy = mode === "development" && env.VITE_REMOTE_ASSET_PROXY_ENABLED === "true";
  const devHost = env.VITE_DEV_HOST || "127.0.0.1";
  const devAllowedHosts = (env.VITE_DEV_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean);

  if (enableProxy && (!proxyPath || !proxyTarget)) {
    throw new Error(
      "VITE_REMOTE_ASSET_PROXY_PATH and VITE_REMOTE_ASSET_PROXY_TARGET are required when VITE_REMOTE_ASSET_PROXY_ENABLED=true."
    );
  }

  const basePath = readClassicBasePath(env.CLASSIC_BASE_PATH);
  const appDir = readClassicAppDir(env.CLASSIC_APP_DIR);

  return {
    root: classicRoot,
    envDir: appRoot,
    // SvelteKit 3 does not export `base` from `$app/paths`; `#classic/paths` reads it from here.
    define: {
      __CLASSIC_BASE_PATH__: JSON.stringify(basePath),
      __CLASSIC_APP_DIR__: JSON.stringify(appDir)
    },
    plugins: [
      routeKeyPlugin(),
      // Reborn's library addresses its pages, endpoints and static files from the root; under the
      // base path they must carry it (see src/lib/vite/reborn-root-paths.ts).
      rebornRootPathPlugin({
        rebornLibDir: fileURLToPath(new URL("../src/lib", import.meta.url)),
        basePath
      }),
      rebornStaticPlugin({
        rebornStaticDir: fileURLToPath(new URL("../static", import.meta.url)),
        classicStaticDir: fileURLToPath(new URL("./static", import.meta.url)),
        basePath
      }),
      sveltekit({
        adapter: adapter({ out: "classic/build" }),
        paths: { base: basePath as "" | `/${string}` },
        appDir,
        env: { dir: appRoot },
        version: { pollInterval: 600_000 }
      }),
      tailwindcss()
    ],
    server: {
      host: devHost,
      strictPort: true,
      ...(devAllowedHosts.length > 0 ? { allowedHosts: devAllowedHosts } : {}),
      watch: { ignored: [ignoreClassicBuildOutput(classicRoot)] },
      fs: { allow: [appRoot, packagesRoot] },
      // The proxy path stays at the root of the dev server because it is the asset base the
      // server hands to the pages.
      ...(enableProxy
        ? {
            proxy: {
              [proxyPath as string]: {
                target: proxyTarget,
                changeOrigin: true,
                secure: true,
                rewrite: (path: string) =>
                  path.startsWith(proxyPath as string) ? path.slice(proxyPath!.length) : path,
                configure: (proxy: import("vite").HttpProxy.ProxyServer) => {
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
